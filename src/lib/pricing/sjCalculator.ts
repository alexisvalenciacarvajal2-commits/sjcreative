/**
 * Motor Contable de Costos Reales, Rentabilidad por Minuto y Esquema de 2 Carriles - SJ Creative
 *
 * Costo Base por Minuto Láser:
 *   $3.805.000 COP/mes / 6.240 min (26 días × 4 h/día × 60) = $609,77 COP/min (configurable hasta $800/min).
 *
 * Esquema de 2 Carriles:
 *   - Carril 1 (Estándar / Vitrina / Mayorista B2B): $0 alistamiento, sin mínimo al detal, escala 6/12/50/100 uds.
 *   - Carril 2 (Personalizado): (Área_m2 × Costo_Bruto_m2 × 1.15 × Multiplicador) + (Minutos × Costo_Minuto) + $5.000_Alistamiento.
 *     Redondeo al múltiplo superior de $500 COP; si es < $10.000 COP se bloquea producción y sugiere N uds o vitrina.
 */

import {
  PublicStorefrontConfig,
  SjFixedCostsConfig,
  VitrinaProductItem,
  WorkshopSettings,
} from '../../types';
import acrylicMirrorTopperImg from '../../assets/images/acrylic_mirror_topper_1796944174761.jpg';
import mdfPastryBlondasImg from '../../assets/images/mdf_pastry_blondas_1796944174690.jpg';
import cisnerosSouvenirPinsImg from '../../assets/images/cisneros_souvenir_pins_1796944175067.jpg';
import laserDecorativeSignImg from '../../assets/images/laser_decorative_sign_1796944176645.jpg';

export type SjMaterialCategoria = 'Acrílicos' | 'MDF' | 'Cartulina' | 'Adhesivos';
export type TarifaComercial = 'detal' | 'mayorista';
export type QuotationLane = 'estandar_mayorista' | 'estandar_catalogo' | 'personalizado_detal';

export const STOREFRONT_DEFAULT_IMAGES = {
  topper: acrylicMirrorTopperImg,
  blondas: mdfPastryBlondasImg,
  souvenirs: cisnerosSouvenirPinsImg,
  letrero: laserDecorativeSignImg,
} as const;

export interface SjMaterialPricing {
  key: SjMaterialKey;
  nombre: string;
  categoria: SjMaterialCategoria;
  valorLamina: number;
  divisorArea: number;
  multiplicador: number; // Compatibilidad histórica (no define el precio real)
  multiplicadorMayor?: number;
  espesorMm: number;
  anchoHojaMm: number;
  altoHojaMm: number;
  velocidadCorteMmS?: number; // Velocidad típica de corte 1 pasada en Ruijie 1390
}

export type SjMaterialKey =
  | 'acrilico_3mm'
  | 'acrilico_cristal_3mm'
  | 'acrilico_dorado'
  | 'acrilico_espejo_plata'
  | 'acrilico_espejo_dorado'
  | 'acrilico_espejo_oro_rosa'
  | 'mdf_3mm'
  | 'mdf_cara_blanca'
  | 'mdf_4mm'
  | 'mdf_5_5mm'
  | 'mdf_9mm'
  | 'cartulina'
  | 'adhesivo_color'
  | 'adhesivo_metalizado';

export const MATERIAL_PRICING_OVERRIDES_KEY = 'sj_material_pricing_overrides_v3';

// 1. BASE DE DATOS CALIBRADA DE MATERIALES A PRECIOS REALES DE MERCADO (COP)
export const BASE_DATOS_MATERIALES: Record<SjMaterialKey, SjMaterialPricing> = {
  // Acrílicos (Lámina estándar: 2.1 m²)
  acrilico_3mm: {
    key: 'acrilico_3mm',
    nombre: 'Acrílico Color 3mm',
    categoria: 'Acrílicos',
    valorLamina: 280000, // Mínimo real de mercado ($133.333/m²)
    divisorArea: 2.1,
    multiplicador: 3.5,
    multiplicadorMayor: 3.2,
    espesorMm: 3,
    anchoHojaMm: 1200,
    altoHojaMm: 1750,
    velocidadCorteMmS: 16,
  },
  acrilico_cristal_3mm: {
    key: 'acrilico_cristal_3mm',
    nombre: 'Acrílico Cristal 3mm',
    categoria: 'Acrílicos',
    valorLamina: 280000, // $133.333/m²
    divisorArea: 2.1,
    multiplicador: 3.5,
    multiplicadorMayor: 3.2,
    espesorMm: 3,
    anchoHojaMm: 1200,
    altoHojaMm: 1750,
    velocidadCorteMmS: 16,
  },
  acrilico_dorado: {
    key: 'acrilico_dorado',
    nombre: 'Acrílico Espejo Dorado 3mm',
    categoria: 'Acrílicos',
    valorLamina: 315000, // Rango real $310.000 - $320.000 ($150.000/m²)
    divisorArea: 2.1,
    multiplicador: 4.0,
    multiplicadorMayor: 3.6,
    espesorMm: 3,
    anchoHojaMm: 1200,
    altoHojaMm: 1750,
    velocidadCorteMmS: 16,
  },
  acrilico_espejo_plata: {
    key: 'acrilico_espejo_plata',
    nombre: 'Acrílico Espejo Plata',
    categoria: 'Acrílicos',
    valorLamina: 315000, // $150.000/m²
    divisorArea: 2.1,
    multiplicador: 4.0,
    multiplicadorMayor: 3.6,
    espesorMm: 2,
    anchoHojaMm: 1200,
    altoHojaMm: 1750,
    velocidadCorteMmS: 17,
  },
  acrilico_espejo_dorado: {
    key: 'acrilico_espejo_dorado',
    nombre: 'Acrílico Espejo Dorado',
    categoria: 'Acrílicos',
    valorLamina: 315000, // $150.000/m²
    divisorArea: 2.1,
    multiplicador: 4.0,
    multiplicadorMayor: 3.6,
    espesorMm: 2,
    anchoHojaMm: 1200,
    altoHojaMm: 1750,
    velocidadCorteMmS: 17,
  },
  acrilico_espejo_oro_rosa: {
    key: 'acrilico_espejo_oro_rosa',
    nombre: 'Acrílico Espejo Oro Rosa',
    categoria: 'Acrílicos',
    valorLamina: 315000, // $150.000/m²
    divisorArea: 2.1,
    multiplicador: 4.0,
    multiplicadorMayor: 3.6,
    espesorMm: 2,
    anchoHojaMm: 1200,
    altoHojaMm: 1750,
    velocidadCorteMmS: 17,
  },

  // MDF (Tablero estándar 1.83m × 2.44m: 4.4 m²)
  mdf_3mm: {
    key: 'mdf_3mm',
    nombre: 'MDF 3mm Crudo',
    categoria: 'MDF',
    valorLamina: 45000, // $10.227/m²
    divisorArea: 4.4,
    multiplicador: 4.5,
    multiplicadorMayor: 3.8,
    espesorMm: 3,
    anchoHojaMm: 1830,
    altoHojaMm: 2440,
    velocidadCorteMmS: 22,
  },
  mdf_cara_blanca: {
    key: 'mdf_cara_blanca',
    nombre: 'MDF Cara Blanca',
    categoria: 'MDF',
    valorLamina: 75000, // $17.045/m²
    divisorArea: 4.4,
    multiplicador: 4.5,
    multiplicadorMayor: 4.0,
    espesorMm: 3,
    anchoHojaMm: 1830,
    altoHojaMm: 2440,
    velocidadCorteMmS: 20,
  },
  mdf_4mm: {
    key: 'mdf_4mm',
    nombre: 'MDF 4mm',
    categoria: 'MDF',
    valorLamina: 75000, // $17.045/m²
    divisorArea: 4.4,
    multiplicador: 4.5,
    multiplicadorMayor: 4.0,
    espesorMm: 4,
    anchoHojaMm: 1830,
    altoHojaMm: 2440,
    velocidadCorteMmS: 15,
  },
  mdf_5_5mm: {
    key: 'mdf_5_5mm',
    nombre: 'MDF 5.5mm',
    categoria: 'MDF',
    valorLamina: 85000, // $19.318/m²
    divisorArea: 4.4,
    multiplicador: 4.0,
    multiplicadorMayor: 3.6,
    espesorMm: 5.5,
    anchoHojaMm: 1830,
    altoHojaMm: 2440,
    velocidadCorteMmS: 11,
  },
  mdf_9mm: {
    key: 'mdf_9mm',
    nombre: 'MDF 9mm',
    categoria: 'MDF',
    valorLamina: 110000, // Unificado en $110.000 ($25.000/m²)
    divisorArea: 4.4,
    multiplicador: 4.0,
    multiplicadorMayor: 3.6,
    espesorMm: 9,
    anchoHojaMm: 1830,
    altoHojaMm: 2440,
    velocidadCorteMmS: 7,
  },

  // Cartulina / Papelería Creativa (Pliego 0.70m × 1.00m: 0.7 m²)
  cartulina: {
    key: 'cartulina',
    nombre: 'Cartulina / Metalizada / Opalina',
    categoria: 'Cartulina',
    valorLamina: 4500,
    divisorArea: 0.7,
    multiplicador: 3.5,
    multiplicadorMayor: 2.8,
    espesorMm: 0.4,
    anchoHojaMm: 700,
    altoHojaMm: 1000,
    velocidadCorteMmS: 38,
  },

  // Adhesivos / Vinilos (Rollo 0.60m × 1m: 0.6 m²)
  adhesivo_color: {
    key: 'adhesivo_color',
    nombre: 'Adhesivo Color',
    categoria: 'Adhesivos',
    valorLamina: 7000,
    divisorArea: 0.6,
    multiplicador: 3.0,
    multiplicadorMayor: 2.8,
    espesorMm: 0.2,
    anchoHojaMm: 600,
    altoHojaMm: 1000,
    velocidadCorteMmS: 40,
  },
  adhesivo_metalizado: {
    key: 'adhesivo_metalizado',
    nombre: 'Adhesivo Metalizado',
    categoria: 'Adhesivos',
    valorLamina: 15000,
    divisorArea: 0.6,
    multiplicador: 3.0,
    multiplicadorMayor: 2.8,
    espesorMm: 0.2,
    anchoHojaMm: 600,
    altoHojaMm: 1000,
    velocidadCorteMmS: 40,
  },
};

export type MaterialPricingOverrides = Partial<
  Record<
    SjMaterialKey,
    {
      valorLamina?: number;
      multiplicador?: number;
      multiplicadorMayor?: number;
    }
  >
>;

export function loadMaterialPricingOverrides(): MaterialPricingOverrides {
  try {
    const raw = localStorage.getItem(MATERIAL_PRICING_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveMaterialPricingOverrides(overrides: MaterialPricingOverrides): void {
  try {
    localStorage.setItem(MATERIAL_PRICING_OVERRIDES_KEY, JSON.stringify(overrides));
  } catch {}
}

export function getEffectiveMaterialsMap(
  explicitOverrides?: MaterialPricingOverrides
): Record<SjMaterialKey, SjMaterialPricing> {
  const overrides =
    explicitOverrides !== undefined ? explicitOverrides : loadMaterialPricingOverrides();
  const result = {} as Record<SjMaterialKey, SjMaterialPricing>;
  (Object.keys(BASE_DATOS_MATERIALES) as SjMaterialKey[]).forEach((key) => {
    const base = BASE_DATOS_MATERIALES[key];
    const ov = overrides[key];
    result[key] = ov
      ? {
          ...base,
          valorLamina:
            typeof ov.valorLamina === 'number' && ov.valorLamina > 0
              ? ov.valorLamina
              : base.valorLamina,
          multiplicador:
            typeof ov.multiplicador === 'number' && ov.multiplicador > 0
              ? ov.multiplicador
              : base.multiplicador,
          multiplicadorMayor:
            typeof ov.multiplicadorMayor === 'number' && ov.multiplicadorMayor > 0
              ? ov.multiplicadorMayor
              : base.multiplicadorMayor,
        }
      : base;
  });
  return result;
}

export const LISTA_MATERIALES_SJ: SjMaterialPricing[] = Object.values(BASE_DATOS_MATERIALES);

export const CUSTOM_ORDER_MIN_THRESHOLD_COP = 10000;

export const CONFIG_TALLER = {
  costoMinutoLaser: 609.78, // Base real $3.805.000 / 6.240 min = $609,77/min (configurable hasta $800/min)
  tarifaMinimaOrden: 10000, // Umbral de viabilidad ($10.000 COP) para pedidos personalizados
  mermaTecnicaMaterialPct: 15, // 15% merma técnica obligatoria sobre material consumido
};

export const DEFAULT_SJ_FIXED_COSTS: SjFixedCostsConfig = {
  rentMonthly: 800000, // Arriendo real local Cisneros
  utilitiesMonthly: 260000, // EPM $185k + Internet $50k + Acueducto $25k
  taxesMonthly: 45000, // Industria y Comercio ($260k + $45k = $305.000 servicios/impuestos)
  payrollMode: 'actual',
  payrollCurrentMonthly: 2400000, // Nómina actual ($1.4M operador + $1.0M asesor -> $3.505.000 + $300k mant = $3.805.000)
  payrollLegalMonthly: 5531000, // Meta legal 2026 2 empleados con prestaciones ($6.636.000 total)
  payrollMonthly: 2400000,
  maintenanceTubeMonthly: 300000, // Reserva mensual tubo CO2, lente y chiller ($3.805.000 total / 6.240 min = $609,77/min)
  workingDaysPerMonth: 26,
  productiveLaserHoursPerDay: 4,
  productiveHoursMonthly: 104, // 26 días × 4 h/día = 104 h/mes (6.240 min)
  targetMarginPercent: 45,
  b2bMarginPercent: 25,
  minRetailFee: 10000,
  customSetupDesignFee: 5000, // Tarifa fija de alistamiento / montaje Carril 2 ($5.000 COP por pedido)
  laserMinuteRateCop: 0, // 0 = usa costo base real ($609,77/min); configurable hasta $800/min
  designQuickFee: 4000,
  designComplexFee: 12000,
  manualFinishHourlyRate: 18000,
  customLeadTimeText: '2 a 4 días hábiles tras aprobación de diseño y abono del 50%',
  standardLeadTimeText: '24 a 48 horas hábiles',
};

/**
 * Fórmula contable de Margen Bruto Real sobre Venta: Precio = Costo / (1 - Margen%).
 * Tope de seguridad en 85% para evitar divisiones por cero.
 */
export function applyGrossMarginOnSales(cost: number, marginPercent: number): number {
  const safeMargin = Math.max(0, Math.min(85, Number.isFinite(marginPercent) ? marginPercent : 0));
  const divisor = Math.max(0.15, 1 - safeMargin / 100);
  return cost / divisor;
}

export function getEffectiveSjFixedCosts(
  partial?: Partial<SjFixedCostsConfig>
): SjFixedCostsConfig {
  const payrollMode: 'actual' | 'legal' =
    partial?.payrollMode === 'legal' ? 'legal' : 'actual';

  const payrollCurrentMonthly =
    typeof partial?.payrollCurrentMonthly === 'number' && partial.payrollCurrentMonthly >= 0
      ? partial.payrollCurrentMonthly
      : typeof partial?.payrollMonthly === 'number' &&
          partial.payrollMonthly >= 0 &&
          payrollMode === 'actual'
        ? partial.payrollMonthly
        : DEFAULT_SJ_FIXED_COSTS.payrollCurrentMonthly!;

  const payrollLegalMonthly =
    typeof partial?.payrollLegalMonthly === 'number' && partial.payrollLegalMonthly >= 0
      ? partial.payrollLegalMonthly
      : typeof partial?.payrollMonthly === 'number' &&
          partial.payrollMonthly >= 0 &&
          payrollMode === 'legal'
        ? partial.payrollMonthly
        : DEFAULT_SJ_FIXED_COSTS.payrollLegalMonthly!;

  const activePayroll =
    payrollMode === 'legal' ? payrollLegalMonthly : payrollCurrentMonthly;

  const workingDaysPerMonth =
    typeof partial?.workingDaysPerMonth === 'number' && partial.workingDaysPerMonth > 0
      ? Math.round(partial.workingDaysPerMonth)
      : DEFAULT_SJ_FIXED_COSTS.workingDaysPerMonth!;

  const productiveLaserHoursPerDay =
    typeof partial?.productiveLaserHoursPerDay === 'number' &&
    partial.productiveLaserHoursPerDay > 0
      ? partial.productiveLaserHoursPerDay
      : DEFAULT_SJ_FIXED_COSTS.productiveLaserHoursPerDay!;

  // Si hay días y horas/día configurados, derivar horas productivas al mes exactamente: días * horas/día
  const derivedMonthlyHours = Number(
    (workingDaysPerMonth * productiveLaserHoursPerDay).toFixed(2)
  );
  const productiveHoursMonthly =
    typeof partial?.workingDaysPerMonth === 'number' ||
    typeof partial?.productiveLaserHoursPerDay === 'number'
      ? derivedMonthlyHours
      : typeof partial?.productiveHoursMonthly === 'number' && partial.productiveHoursMonthly > 0
        ? partial.productiveHoursMonthly
        : derivedMonthlyHours;

  return {
    rentMonthly:
      typeof partial?.rentMonthly === 'number' && partial.rentMonthly >= 0
        ? partial.rentMonthly
        : DEFAULT_SJ_FIXED_COSTS.rentMonthly,
    utilitiesMonthly:
      typeof partial?.utilitiesMonthly === 'number' && partial.utilitiesMonthly >= 0
        ? partial.utilitiesMonthly
        : DEFAULT_SJ_FIXED_COSTS.utilitiesMonthly,
    taxesMonthly:
      typeof partial?.taxesMonthly === 'number' && partial.taxesMonthly >= 0
        ? partial.taxesMonthly
        : DEFAULT_SJ_FIXED_COSTS.taxesMonthly!,
    payrollMode,
    payrollCurrentMonthly,
    payrollLegalMonthly,
    payrollMonthly: activePayroll,
    maintenanceTubeMonthly:
      typeof partial?.maintenanceTubeMonthly === 'number' && partial.maintenanceTubeMonthly >= 0
        ? partial.maintenanceTubeMonthly
        : DEFAULT_SJ_FIXED_COSTS.maintenanceTubeMonthly,
    workingDaysPerMonth,
    productiveLaserHoursPerDay,
    productiveHoursMonthly,
    targetMarginPercent:
      typeof partial?.targetMarginPercent === 'number' && partial.targetMarginPercent >= 0
        ? partial.targetMarginPercent
        : DEFAULT_SJ_FIXED_COSTS.targetMarginPercent,
    b2bMarginPercent:
      typeof partial?.b2bMarginPercent === 'number' && partial.b2bMarginPercent >= 0
        ? partial.b2bMarginPercent
        : DEFAULT_SJ_FIXED_COSTS.b2bMarginPercent,
    minRetailFee:
      typeof partial?.minRetailFee === 'number' && partial.minRetailFee >= 0
        ? partial.minRetailFee
        : DEFAULT_SJ_FIXED_COSTS.minRetailFee,
    customSetupDesignFee:
      typeof partial?.customSetupDesignFee === 'number' && partial.customSetupDesignFee >= 0
        ? partial.customSetupDesignFee
        : DEFAULT_SJ_FIXED_COSTS.customSetupDesignFee!,
    laserMinuteRateCop:
      typeof partial?.laserMinuteRateCop === 'number' && partial.laserMinuteRateCop >= 0
        ? partial.laserMinuteRateCop
        : DEFAULT_SJ_FIXED_COSTS.laserMinuteRateCop!,
    designQuickFee:
      typeof partial?.designQuickFee === 'number' && partial.designQuickFee >= 0
        ? partial.designQuickFee
        : DEFAULT_SJ_FIXED_COSTS.designQuickFee,
    designComplexFee:
      typeof partial?.designComplexFee === 'number' && partial.designComplexFee >= 0
        ? partial.designComplexFee
        : DEFAULT_SJ_FIXED_COSTS.designComplexFee,
    manualFinishHourlyRate:
      typeof partial?.manualFinishHourlyRate === 'number' && partial.manualFinishHourlyRate >= 0
        ? partial.manualFinishHourlyRate
        : DEFAULT_SJ_FIXED_COSTS.manualFinishHourlyRate,
    customLeadTimeText:
      partial?.customLeadTimeText?.trim() || DEFAULT_SJ_FIXED_COSTS.customLeadTimeText!,
    standardLeadTimeText:
      partial?.standardLeadTimeText?.trim() || DEFAULT_SJ_FIXED_COSTS.standardLeadTimeText!,
  };
}

export interface SjFixedCostSummary {
  totalFixedMonthly: number;
  productiveMinutesMonthly: number;
  fixedCostPerMinute: number;
  effectiveLaserMinuteRate: number;
  workingDaysPerMonth: number;
  productiveLaserHoursPerDay: number;
  activePayrollMonthly: number;
  config: SjFixedCostsConfig;
}

export function computeSjFixedCostSummary(
  partial?: Partial<SjFixedCostsConfig>
): SjFixedCostSummary {
  const config = getEffectiveSjFixedCosts(partial);
  const activePayrollMonthly = config.payrollMonthly;
  const totalFixedMonthly =
    config.rentMonthly +
    config.utilitiesMonthly +
    (config.taxesMonthly || 0) +
    activePayrollMonthly +
    config.maintenanceTubeMonthly;

  const workingDaysPerMonth = config.workingDaysPerMonth || 26;
  const productiveLaserHoursPerDay = config.productiveLaserHoursPerDay || 4;
  const productiveMinutesMonthly = Math.max(
    60,
    Math.round(workingDaysPerMonth * productiveLaserHoursPerDay * 60)
  );
  const fixedCostPerMinute = totalFixedMonthly / productiveMinutesMonthly;
  const effectiveLaserMinuteRate =
    typeof config.laserMinuteRateCop === 'number' && config.laserMinuteRateCop > 0
      ? config.laserMinuteRateCop
      : fixedCostPerMinute;

  return {
    totalFixedMonthly,
    productiveMinutesMonthly,
    fixedCostPerMinute,
    effectiveLaserMinuteRate,
    workingDaysPerMonth,
    productiveLaserHoursPerDay,
    activePayrollMonthly,
    config,
  };
}

export type DesignWorkTier = 'ready_file' | 'quick_adjust' | 'custom_complex';

export interface RealCostQuotationInput {
  materialKey: SjMaterialKey;
  anchoCm: number;
  altoCm: number;
  cantidad: number;
  includeAdhesiveLaminate: boolean;
  includeCut: boolean;
  includeMark: boolean;
  includeEngrave: boolean;
  includeManualFinish: boolean;
  passes: 1 | 2 | 3;
  manualMinutesOverride?: number | null;
  designTier: DesignWorkTier;
  tarifa: TarifaComercial;
  lane?: QuotationLane;
  fixedCosts?: Partial<SjFixedCostsConfig>;
  materialPricingOverrides?: MaterialPricingOverrides;
}

export interface RealCostQuotationResult {
  materialKey: SjMaterialKey;
  material: string;
  categoria: SjMaterialCategoria;
  tarifa: TarifaComercial;
  lane: QuotationLane;
  b2bMinQtyFallback: boolean;
  dimensiones: string;
  anchoCm: number;
  altoCm: number;
  cantidad: number;
  areaUnitariaM2: number;
  areaTotalM2: number;
  passes: 1 | 2 | 3;
  processTags: string[];
  estimatedMinutesBreakdown: {
    cutMinutes: number;
    markMinutes: number;
    engraveMinutes: number;
    totalAutoMachineMinutes: number;
    effectiveMachineMinutes: number;
    manualFinishMinutes: number;
  };
  costBreakdown: {
    rawMaterialCost: number;
    adhesiveCost: number;
    materialWaste15Cost: number;
    materialCostWithWaste: number;
    fixedCostPerMinute: number;
    machineFixedCost: number;
    setupDesignCost: number;
    designCost: number;
    manualFinishCost: number;
    breakEvenBaseCost: number;
    marginPercentApplied: number;
    targetProfitCop: number;
  };
  /** Precio de la pieza SIN tarifa de alistamiento ni piso mínimo (para consolidar en carritos multipieza) */
  variableSellingPrice: number;
  materialSellingPrice: number;
  laserSellingPrice: number;
  /** Tarifa fija de alistamiento/montaje Carril 2 ($5.000 COP; $0 en Carril 1) */
  setupSellingPrice: number;
  multiplicadorAplicado: number;
  effectiveMinuteRate: number;
  volumeScaleLabel?: string;
  volumeDiscountPct: number;
  subtotalCalculado: number;
  totalCobrar: number;
  precioUnitarioFinal: number;
  aplicoTarifaMinima: boolean;
  /** True únicamente en personalizados cuyo valor exacto calculado es < $10.000 COP */
  isBelowCustomMinimum: boolean;
  customMinThresholdCop: number;
  suggestedUnitsForMinimum: number;
}

export function resolveWholesaleVolumeScale(quantity: number): {
  factor: number;
  discountPct: number;
  label?: string;
} {
  const safeQty = Math.max(1, Math.round(quantity || 1));
  if (safeQty >= 100) return { factor: 0.78, discountPct: 22, label: 'Escala 100+ uds (-22%)' };
  if (safeQty >= 50) return { factor: 0.84, discountPct: 16, label: 'Escala 50+ uds (-16%)' };
  if (safeQty >= 12) return { factor: 0.90, discountPct: 10, label: 'Escala 12+ uds (-10%)' };
  if (safeQty >= 6) return { factor: 0.95, discountPct: 5, label: 'Escala 6+ uds (-5%)' };
  return { factor: 1, discountPct: 0 };
}

export function estimateRealMachineMinutes(params: {
  materialKey: SjMaterialKey;
  anchoCm: number;
  altoCm: number;
  cantidad: number;
  includeCut: boolean;
  includeMark: boolean;
  includeEngrave: boolean;
  includeManualFinish: boolean;
  passes: 1 | 2 | 3;
  materialPricingOverrides?: MaterialPricingOverrides;
}) {
  const mat =
    getEffectiveMaterialsMap(params.materialPricingOverrides)[params.materialKey] ||
    BASE_DATOS_MATERIALES[params.materialKey];
  const wCm = Math.max(0.5, Number.isFinite(params.anchoCm) ? params.anchoCm : 0.5);
  const hCm = Math.max(0.5, Number.isFinite(params.altoCm) ? params.altoCm : 0.5);
  const qty = Math.max(1, Math.round(Number.isFinite(params.cantidad) ? params.cantidad : 1));
  const areaCm2Total = wCm * hCm * qty;
  // Perímetro estimado incluyendo geometría interna típica (×1.8 sobre caja envolvente)
  const perimeterMmTotal = 2 * (wCm + hCm) * 10 * 1.8 * qty;

  const speedMmS =
    mat.velocidadCorteMmS ??
    (mat.espesorMm >= 9 ? 7 : mat.espesorMm >= 5 ? 11 : mat.espesorMm >= 4 ? 14 : 18);

  const cutMinutesBase = params.includeCut
    ? Math.max(0.6, perimeterMmTotal / (speedMmS * 60) + qty * 0.15)
    : 0;
  const cutMinutes = Number((cutMinutesBase * params.passes).toFixed(1));

  const markMinutes = params.includeMark
    ? Number(Math.max(0.4, (perimeterMmTotal * 0.75) / (85 * 60) + qty * 0.1).toFixed(1))
    : 0;

  const engraveMinutes = params.includeEngrave
    ? Number(Math.max(1.2, (areaCm2Total * 0.45) / 14).toFixed(1))
    : 0;

  const totalAutoMachineMinutes = Number(
    Math.max(0.5, cutMinutes + markMinutes + engraveMinutes).toFixed(1)
  );

  const manualFinishMinutes = params.includeManualFinish
    ? Math.max(4, Math.round(qty * 2.5 + areaCm2Total / 250))
    : 0;

  return {
    cutMinutes,
    markMinutes,
    engraveMinutes,
    totalAutoMachineMinutes,
    manualFinishMinutes,
  };
}

export function calcularCotizacionCostosReales(
  input: RealCostQuotationInput
): RealCostQuotationResult {
  const effectiveMap = getEffectiveMaterialsMap(input.materialPricingOverrides);
  const material = effectiveMap[input.materialKey] || BASE_DATOS_MATERIALES[input.materialKey];
  const fixedSummary = computeSjFixedCostSummary(input.fixedCosts);
  const cfg = fixedSummary.config;

  const safeW = Math.max(0.5, Number.isFinite(input.anchoCm) ? input.anchoCm : 0.5);
  const safeH = Math.max(0.5, Number.isFinite(input.altoCm) ? input.altoCm : 0.5);
  const safeQty = Math.max(1, Math.round(Number.isFinite(input.cantidad) ? input.cantidad : 1));
  const b2bMinQtyFallback = input.tarifa === 'mayorista' && safeQty < 6;
  const effectiveTarifa: TarifaComercial = b2bMinQtyFallback ? 'detal' : input.tarifa;

  // Regla de 2 Carriles + Catálogo Estándar sin mínimo
  const lane: QuotationLane =
    input.lane ||
    (effectiveTarifa === 'mayorista' ? 'estandar_mayorista' : 'personalizado_detal');
  const isStandardLane = lane === 'estandar_mayorista' || lane === 'estandar_catalogo';

  const areaUnitariaM2 = (safeW / 100) * (safeH / 100);
  const areaTotalM2 = areaUnitariaM2 * safeQty;

  // 1. Material + Adhesivo/Laminado + 15% merma técnica obligatoria
  const costoBrutoM2 = material.valorLamina / Math.max(0.1, material.divisorArea);
  const rawMaterialCost = areaTotalM2 * costoBrutoM2;
  const adhesiveMat = effectiveMap.adhesivo_color || BASE_DATOS_MATERIALES.adhesivo_color;
  const adhesiveM2Cost = adhesiveMat.valorLamina / Math.max(0.1, adhesiveMat.divisorArea);
  const adhesiveCost = input.includeAdhesiveLaminate ? areaTotalM2 * adhesiveM2Cost : 0;
  const materialSubtotal = rawMaterialCost + adhesiveCost;
  const materialWaste15Cost = materialSubtotal * (CONFIG_TALLER.mermaTecnicaMaterialPct / 100);
  const materialCostWithWaste = materialSubtotal + materialWaste15Cost;

  // 2. Tiempo real de máquina × Costo por Minuto Real de Taller
  const est = estimateRealMachineMinutes({
    materialKey: input.materialKey,
    anchoCm: safeW,
    altoCm: safeH,
    cantidad: safeQty,
    includeCut: input.includeCut,
    includeMark: input.includeMark,
    includeEngrave: input.includeEngrave,
    includeManualFinish: input.includeManualFinish,
    passes: input.passes,
    materialPricingOverrides: input.materialPricingOverrides,
  });

  const effectiveMachineMinutes =
    typeof input.manualMinutesOverride === 'number' &&
    Number.isFinite(input.manualMinutesOverride) &&
    input.manualMinutesOverride >= 0
      ? input.manualMinutesOverride
      : est.totalAutoMachineMinutes;

  const machineFixedCost = effectiveMachineMinutes * fixedSummary.fixedCostPerMinute;

  // 3. Alistamiento y Diseño ($0 en Carril 1 Estándar/Mayorista; $5.000 fijo en Carril 2 Personalizado)
  const setupDesignCost = isStandardLane ? 0 : Math.max(0, cfg.customSetupDesignFee ?? 5000);

  const extraDesignTierCost = isStandardLane
    ? 0
    : input.designTier === 'custom_complex'
      ? cfg.designComplexFee
      : input.designTier === 'quick_adjust'
        ? cfg.designQuickFee
        : 0;

  const designCost = setupDesignCost + extraDesignTierCost;

  const manualFinishCost = input.includeManualFinish
    ? (est.manualFinishMinutes / 60) * cfg.manualFinishHourlyRate
    : 0;

  // 4. Fórmula Técnica de Cálculo:
  //    Precio_Calculado = (Área_m2 * Costo_Bruto_m2 * 1.15 * Multiplicador) + (Minutos_Láser * Costo_Minuto) + $5.000_Alistamiento
  //    Carril 1 aplica multiplicador mayorista + escala por volumen (6, 12, 50, 100 uds) y $0 alistamiento.
  const multiplicadorAplicado = isStandardLane
    ? (material.multiplicadorMayor ?? material.multiplicador)
    : material.multiplicador;
  const volumeScale = isStandardLane
    ? resolveWholesaleVolumeScale(safeQty)
    : { factor: 1, discountPct: 0, label: undefined };

  const effectiveMinuteRate =
    typeof cfg.laserMinuteRateCop === 'number' && cfg.laserMinuteRateCop > 0
      ? cfg.laserMinuteRateCop
      : fixedSummary.fixedCostPerMinute;

  const materialSellingPrice = materialCostWithWaste * multiplicadorAplicado * volumeScale.factor;
  const laserSellingPrice = effectiveMachineMinutes * effectiveMinuteRate * volumeScale.factor;
  const variableSellingPrice = Math.round(
    materialSellingPrice + laserSellingPrice + extraDesignTierCost + manualFinishCost
  );
  const setupSellingPrice = Math.round(setupDesignCost);

  const breakEvenBaseCost =
    materialCostWithWaste + machineFixedCost + extraDesignTierCost + manualFinishCost;
  const rawCalculatedTotal = variableSellingPrice + setupSellingPrice;
  const subtotalCalculado = roundUp500COP(rawCalculatedTotal);
  const totalCobrar = subtotalCalculado;
  const marginPercentApplied =
    totalCobrar > 0
      ? Math.max(0, Math.round(((totalCobrar - breakEvenBaseCost) / totalCobrar) * 100))
      : 0;
  const aplicoTarifaMinima = false;
  const customMinThresholdCop = CUSTOM_ORDER_MIN_THRESHOLD_COP;
  const isBelowCustomMinimum =
    lane === 'personalizado_detal' && totalCobrar > 0 && totalCobrar < customMinThresholdCop;

  let suggestedUnitsForMinimum = safeQty;
  if (isBelowCustomMinimum) {
    suggestedUnitsForMinimum = findSuggestedUnitsForCustomMinimum(
      safeQty,
      (testQty) => {
        const testAreaM2 = areaUnitariaM2 * testQty;
        const testMatCost =
          (testAreaM2 * costoBrutoM2 + (input.includeAdhesiveLaminate ? testAreaM2 * adhesiveM2Cost : 0)) *
          (1 + CONFIG_TALLER.mermaTecnicaMaterialPct / 100);
        const testEst = estimateRealMachineMinutes({
          materialKey: input.materialKey,
          anchoCm: safeW,
          altoCm: safeH,
          cantidad: testQty,
          includeCut: input.includeCut,
          includeMark: input.includeMark,
          includeEngrave: input.includeEngrave,
          includeManualFinish: input.includeManualFinish,
          passes: input.passes,
          materialPricingOverrides: input.materialPricingOverrides,
        });
        const testMinutes =
          typeof input.manualMinutesOverride === 'number' &&
          Number.isFinite(input.manualMinutesOverride) &&
          input.manualMinutesOverride >= 0
            ? (input.manualMinutesOverride / safeQty) * testQty
            : testEst.totalAutoMachineMinutes;
        const testLaserSelling = testMinutes * effectiveMinuteRate;
        const testManualCost = input.includeManualFinish
          ? (testEst.manualFinishMinutes / 60) * cfg.manualFinishHourlyRate
          : 0;
        const testRaw =
          testMatCost * multiplicadorAplicado +
          testLaserSelling +
          extraDesignTierCost +
          testManualCost +
          setupSellingPrice;
        return roundUp500COP(testRaw);
      },
      totalCobrar,
      customMinThresholdCop
    );
  }

  const processTags: string[] = [];
  if (input.includeCut) {
    processTags.push(input.passes > 1 ? `CORTE · ${input.passes} pasadas` : 'CORTE · 1 pasada');
  }
  if (input.includeMark) processTags.push('MARCADO');
  if (input.includeEngrave) processTags.push('GRABADO');
  if (input.includeAdhesiveLaminate) processTags.push('LAMINADO');
  if (input.includeManualFinish) processTags.push('ACABADO / ENSAMBLE');
  if (processTags.length === 0) processTags.push(`CORTE · ${input.passes}x`);

  return {
    materialKey: input.materialKey,
    material: material.nombre,
    categoria: material.categoria,
    tarifa: effectiveTarifa,
    lane,
    b2bMinQtyFallback,
    dimensiones: `${Number(safeW.toFixed(1))} × ${Number(safeH.toFixed(1))} cm`,
    anchoCm: safeW,
    altoCm: safeH,
    cantidad: safeQty,
    areaUnitariaM2,
    areaTotalM2,
    passes: input.passes,
    processTags,
    estimatedMinutesBreakdown: {
      ...est,
      effectiveMachineMinutes,
    },
    costBreakdown: {
      rawMaterialCost: Math.round(rawMaterialCost),
      adhesiveCost: Math.round(adhesiveCost),
      materialWaste15Cost: Math.round(materialWaste15Cost),
      materialCostWithWaste: Math.round(materialCostWithWaste),
      fixedCostPerMinute: Number(fixedSummary.fixedCostPerMinute.toFixed(2)),
      machineFixedCost: Math.round(machineFixedCost),
      setupDesignCost: Math.round(setupDesignCost),
      designCost: Math.round(designCost),
      manualFinishCost: Math.round(manualFinishCost),
      breakEvenBaseCost: Math.round(breakEvenBaseCost),
      marginPercentApplied,
      targetProfitCop: Math.max(0, Math.round(totalCobrar - breakEvenBaseCost)),
    },
    variableSellingPrice,
    materialSellingPrice: Math.round(materialSellingPrice),
    laserSellingPrice: Math.round(laserSellingPrice),
    setupSellingPrice,
    multiplicadorAplicado,
    effectiveMinuteRate: Number(effectiveMinuteRate.toFixed(2)),
    volumeScaleLabel: volumeScale.label,
    volumeDiscountPct: volumeScale.discountPct,
    subtotalCalculado,
    totalCobrar,
    precioUnitarioFinal: Math.round(totalCobrar / safeQty),
    aplicoTarifaMinima,
    isBelowCustomMinimum,
    customMinThresholdCop,
    suggestedUnitsForMinimum,
  };
}

/**
 * Construye una configuración pública segura para /portal (publicStorefront/config).
 * NUNCA expone arriendos, nómina, costos de lámina ni porcentajes de margen interno.
 */
export function buildPublicStorefrontConfig(
  settings: WorkshopSettings,
  workspaceOwnerUid?: string
): PublicStorefrontConfig {
  const fixedSummary = computeSjFixedCostSummary(settings.sjFixedCosts);
  const cfg = fixedSummary.config;
  const wasteFactor = 1 + CONFIG_TALLER.mermaTecnicaMaterialPct / 100;
  const materialsMap = getEffectiveMaterialsMap(
    (settings.materialPricingOverrides as MaterialPricingOverrides | undefined) ?? {}
  );

  const publicMaterialM2SellingRates: PublicStorefrontConfig['publicMaterialM2SellingRates'] = {};
  (Object.keys(materialsMap) as SjMaterialKey[]).forEach((key) => {
    const mat = materialsMap[key];
    const costoBrutoM2 = mat.valorLamina / Math.max(0.1, mat.divisorArea);
    const sellingRateM2 = Math.round(costoBrutoM2 * wasteFactor * mat.multiplicador);
    const laserSpeedMmS =
      mat.velocidadCorteMmS ??
      (mat.espesorMm >= 9 ? 7 : mat.espesorMm >= 5 ? 11 : mat.espesorMm >= 4 ? 14 : 18);
    publicMaterialM2SellingRates[key] = {
      nombre: mat.nombre,
      espesorMm: mat.espesorMm,
      sellingRateM2,
      laserSpeedMmS,
    };
  });

  const effectiveMinuteRate =
    typeof cfg.laserMinuteRateCop === 'number' && cfg.laserMinuteRateCop > 0
      ? cfg.laserMinuteRateCop
      : fixedSummary.fixedCostPerMinute;

  return {
    workshopName: settings.workshopName || 'SJ Creative & El Taller del Artesano',
    tagline: settings.tagline || 'Corte Láser Ruijie 1390 & Artículos Decorativos en Cisneros',
    phone: settings.phone || '+57 310 458 9201',
    whatsappNumber: settings.whatsappNumber || '573104589201',
    address: settings.address || 'Cisneros, Antioquia',
    currencySymbol: settings.currencySymbol || '$',
    paymentBankInfo:
      settings.paymentBankInfo ||
      'Bancolombia Ahorros · Nequi / Daviplata\nTitular: SJ Creative',
    customLeadTimeText:
      cfg.customLeadTimeText ||
      '2 a 4 días hábiles tras aprobación de diseño y abono del 50%',
    standardLeadTimeText: cfg.standardLeadTimeText || '24 a 48 horas hábiles',
    minRetailFee: CUSTOM_ORDER_MIN_THRESHOLD_COP,
    publicSetupFee: Math.max(0, cfg.customSetupDesignFee ?? 5000),
    publicRatePerMin: Number(effectiveMinuteRate.toFixed(2)),
    publicMaterialM2SellingRates,
    workspaceOwnerUid: workspaceOwnerUid || settings.ownerUid,
    updatedAtIso: new Date().toISOString(),
  };
}

/**
 * Cotizador público Carril 2 para el Portal de Clientes (/portal).
 * Calcula precio exacto en tiempo real sin forzar $10.000; valida el umbral de viabilidad ($10.000 COP).
 */
export function calcularPrecioPublicoPersonalizado(
  publicConfig: PublicStorefrontConfig,
  input: {
    materialKey: string;
    anchoCm: number;
    altoCm: number;
    cantidad: number;
    includeEngrave?: boolean;
  }
): {
  totalCobrar: number;
  precioUnitario: number;
  variableSellingPrice: number;
  publicSetupFee: number;
  aplicoPisoMinimo: boolean;
  isBelowCustomMinimum: boolean;
  suggestedUnitsForMinimum: number;
  estimatedMinutes: number;
  materialLabel: string;
} {
  const matInfo =
    publicConfig.publicMaterialM2SellingRates[input.materialKey] ||
    publicConfig.publicMaterialM2SellingRates.mdf_3mm || {
      nombre: 'MDF 3mm Crudo',
      espesorMm: 3,
      sellingRateM2: 18000,
      laserSpeedMmS: 20,
    };

  const wCm = Math.max(2, Math.min(125, Number.isFinite(input.anchoCm) ? input.anchoCm : 10));
  const hCm = Math.max(2, Math.min(85, Number.isFinite(input.altoCm) ? input.altoCm : 10));
  const qty = Math.max(1, Math.min(500, Math.round(Number.isFinite(input.cantidad) ? input.cantidad : 1)));

  const evalForQty = (testQty: number) => {
    const areaTotalM2 = (wCm / 100) * (hCm / 100) * testQty;
    const areaCm2Total = wCm * hCm * testQty;
    const perimeterMmTotal = 2 * (wCm + hCm) * 10 * 1.8 * testQty;

    const cutMinutes = Math.max(0.6, perimeterMmTotal / (matInfo.laserSpeedMmS * 60) + testQty * 0.15);
    const engraveMinutes = input.includeEngrave ? Math.max(1.2, (areaCm2Total * 0.45) / 14) : 0;
    const estimatedMinutes = Number(Math.max(1, cutMinutes + engraveMinutes).toFixed(1));

    const variableSellingPrice = Math.round(
      areaTotalM2 * matInfo.sellingRateM2 + estimatedMinutes * publicConfig.publicRatePerMin
    );
    const rawSellingPrice = variableSellingPrice + publicConfig.publicSetupFee;
    const totalCobrar = roundUp500COP(rawSellingPrice);
    return { totalCobrar, variableSellingPrice, estimatedMinutes };
  };

  const current = evalForQty(qty);
  const totalCobrar = current.totalCobrar;
  const isBelowCustomMinimum = totalCobrar > 0 && totalCobrar < CUSTOM_ORDER_MIN_THRESHOLD_COP;
  const suggestedUnitsForMinimum = isBelowCustomMinimum
    ? findSuggestedUnitsForCustomMinimum(
        qty,
        (testQty) => evalForQty(testQty).totalCobrar,
        totalCobrar,
        CUSTOM_ORDER_MIN_THRESHOLD_COP
      )
    : qty;

  return {
    totalCobrar,
    precioUnitario: Math.round(totalCobrar / qty),
    variableSellingPrice: current.variableSellingPrice,
    publicSetupFee: publicConfig.publicSetupFee,
    aplicoPisoMinimo: false,
    isBelowCustomMinimum,
    suggestedUnitsForMinimum,
    estimatedMinutes: current.estimatedMinutes,
    materialLabel: matInfo.nombre,
  };
}

export function roundUp500COP(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.ceil(amount / 500) * 500;
}

export function splitDepositAndBalance(
  rawTotal: number,
  depositPct = 50
): { total: number; deposit: number; balance: number } {
  const total = roundUp500COP(rawTotal);
  if (total <= 0) return { total: 0, deposit: 0, balance: 0 };
  const clampedPct = Math.max(0, Math.min(100, depositPct));
  const rawDeposit = (total * clampedPct) / 100;
  const roundedDeposit =
    total >= 1000
      ? clampedPct >= 50
        ? Math.ceil(rawDeposit / 500) * 500
        : Math.round(rawDeposit / 500) * 500
      : Math.round(rawDeposit);
  const deposit = Math.max(0, Math.min(total, roundedDeposit));
  const balance = total - deposit;
  return { total, deposit, balance };
}

export interface CotizacionTrabajoResult {
  materialKey: SjMaterialKey;
  material: string;
  categoria: SjMaterialCategoria;
  tarifa: TarifaComercial;
  b2bMinQtyFallback?: boolean;
  dimensiones: string;
  areaUnitariaM2: number;
  areaTotalM2: number;
  cantidad: number;
  minutosLaser: number;
  multiplicador: number;
  metricasM2: {
    costoBrutoM2: number;
    precioVentaM2: number;
  };
  desgloseCostos: {
    costoBrutoMaterialUnitario: number;
    costoBrutoMaterialTotal: number;
    precioMaterialTotal: number;
    precioLaserTotal: number;
  };
  subtotalCalculado: number;
  totalCobrar: number;
  precioUnitarioFinal: number;
  aplicoTarifaMinima: boolean;
}

// 3. FUNCIÓN DE COMPATIBILIDAD — DELEGA AL MOTOR ÚNICO DE COSTOS REALES Y PUNTO DE EQUILIBRIO
export function cotizarTrabajo(
  materialKey: SjMaterialKey,
  largoM: number,
  anchoM: number,
  minutosLaser = 0,
  cantidad = 1,
  overrides?: {
    costoMinutoLaser?: number;
    tarifaMinimaOrden?: number;
    tarifa?: TarifaComercial;
    customMultiplicador?: number;
    fixedCosts?: Partial<SjFixedCostsConfig>;
  }
): CotizacionTrabajoResult {
  const effectiveMap = getEffectiveMaterialsMap();
  const material = effectiveMap[materialKey] || BASE_DATOS_MATERIALES[materialKey];
  if (!material) {
    throw new Error(`El material '${materialKey}' no existe en la base de datos.`);
  }

  const safeLargo = Math.max(0.005, Number.isFinite(largoM) ? largoM : 0.005);
  const safeAncho = Math.max(0.005, Number.isFinite(anchoM) ? anchoM : 0.005);
  const safeMinutos = Math.max(0, Number.isFinite(minutosLaser) ? minutosLaser : 0);
  const safeCantidad = Math.max(1, Math.round(Number.isFinite(cantidad) ? cantidad : 1));
  const tarifaSolicitada: TarifaComercial = overrides?.tarifa ?? 'detal';

  const mergedFixedCosts: Partial<SjFixedCostsConfig> = {
    ...(overrides?.fixedCosts || {}),
    ...(typeof overrides?.tarifaMinimaOrden === 'number'
      ? { minRetailFee: overrides.tarifaMinimaOrden }
      : {}),
  };

  const realResult = calcularCotizacionCostosReales({
    materialKey,
    anchoCm: safeLargo * 100,
    altoCm: safeAncho * 100,
    cantidad: safeCantidad,
    includeAdhesiveLaminate: false,
    includeCut: true,
    includeMark: false,
    includeEngrave: false,
    includeManualFinish: false,
    passes: 1,
    manualMinutesOverride: safeMinutos > 0 ? safeMinutos : undefined,
    designTier: 'ready_file',
    tarifa: tarifaSolicitada,
    fixedCosts: mergedFixedCosts,
  });

  const costoBrutoM2 = material.valorLamina / Math.max(0.1, material.divisorArea);
  const marginFactor = 1 + realResult.costBreakdown.marginPercentApplied / 100;
  const precioMaterialTotal = Math.round(
    realResult.costBreakdown.materialCostWithWaste * marginFactor
  );
  const precioLaserTotal = Math.round(realResult.costBreakdown.machineFixedCost * marginFactor);
  const precioVentaM2 =
    realResult.areaTotalM2 > 0
      ? Math.round(precioMaterialTotal / realResult.areaTotalM2)
      : Math.round(costoBrutoM2 * marginFactor);

  return {
    materialKey,
    material: realResult.material,
    categoria: realResult.categoria,
    tarifa: realResult.tarifa,
    b2bMinQtyFallback: realResult.b2bMinQtyFallback,
    dimensiones: `${Number((safeLargo * 100).toFixed(1))} cm × ${Number((safeAncho * 100).toFixed(1))} cm`,
    areaUnitariaM2: realResult.areaUnitariaM2,
    areaTotalM2: realResult.areaTotalM2,
    cantidad: realResult.cantidad,
    minutosLaser: realResult.estimatedMinutesBreakdown.effectiveMachineMinutes,
    multiplicador: Number(marginFactor.toFixed(2)),
    metricasM2: {
      costoBrutoM2: Math.round(costoBrutoM2),
      precioVentaM2,
    },
    desgloseCostos: {
      costoBrutoMaterialUnitario: Math.round(realResult.costBreakdown.rawMaterialCost / safeCantidad),
      costoBrutoMaterialTotal: realResult.costBreakdown.rawMaterialCost,
      precioMaterialTotal,
      precioLaserTotal,
    },
    subtotalCalculado: realResult.subtotalCalculado,
    totalCobrar: realResult.totalCobrar,
    precioUnitarioFinal: realResult.precioUnitarioFinal,
    aplicoTarifaMinima: realResult.aplicoTarifaMinima,
  };
}

// 4. TARIFARIO MAYORISTA B2B PRECARGADO (Carril 1: Plantillas Propias — Sin Tarifa de Diseño)
export type B2BCategory = 'Blondas' | 'Toppers Acrílico' | 'Letreros MDF' | 'Pines';

export interface B2BPresetProduct {
  id: string;
  categoria: B2BCategory;
  nombre: string;
  materialKey: SjMaterialKey;
  largoCm: number;
  anchoCm: number;
  minQty: number;
  precioMayoristaUnit: number;
  precioDetalUnit: number;
  minutosEstPorLote: number;
}

export const CATALOGO_MAYORISTA_B2B: B2BPresetProduct[] = [
  // Blondas MDF 3mm / Cara Blanca (140mm – 360mm)
  { id: 'b2b-blonda-140', categoria: 'Blondas', nombre: 'Blonda MDF 140 mm (14 cm)', materialKey: 'mdf_3mm', largoCm: 14, anchoCm: 14, minQty: 12, precioMayoristaUnit: 1300, precioDetalUnit: 2500, minutosEstPorLote: 6 },
  { id: 'b2b-blonda-160', categoria: 'Blondas', nombre: 'Blonda MDF 160 mm (16 cm)', materialKey: 'mdf_3mm', largoCm: 16, anchoCm: 16, minQty: 12, precioMayoristaUnit: 1500, precioDetalUnit: 2800, minutosEstPorLote: 7 },
  { id: 'b2b-blonda-180', categoria: 'Blondas', nombre: 'Blonda MDF 180 mm (18 cm)', materialKey: 'mdf_3mm', largoCm: 18, anchoCm: 18, minQty: 12, precioMayoristaUnit: 1700, precioDetalUnit: 3200, minutosEstPorLote: 8 },
  { id: 'b2b-blonda-200', categoria: 'Blondas', nombre: 'Blonda MDF 200 mm (20 cm)', materialKey: 'mdf_3mm', largoCm: 20, anchoCm: 20, minQty: 12, precioMayoristaUnit: 2200, precioDetalUnit: 3800, minutosEstPorLote: 9 },
  { id: 'b2b-blonda-240', categoria: 'Blondas', nombre: 'Blonda MDF 240 mm (24 cm)', materialKey: 'mdf_3mm', largoCm: 24, anchoCm: 24, minQty: 12, precioMayoristaUnit: 3000, precioDetalUnit: 4800, minutosEstPorLote: 10 },
  { id: 'b2b-blonda-280', categoria: 'Blondas', nombre: 'Blonda MDF 280 mm (28 cm)', materialKey: 'mdf_3mm', largoCm: 28, anchoCm: 28, minQty: 6, precioMayoristaUnit: 3900, precioDetalUnit: 6000, minutosEstPorLote: 7 },
  { id: 'b2b-blonda-300', categoria: 'Blondas', nombre: 'Blonda MDF 300 mm (30 cm)', materialKey: 'mdf_3mm', largoCm: 30, anchoCm: 30, minQty: 6, precioMayoristaUnit: 4600, precioDetalUnit: 7000, minutosEstPorLote: 8 },
  { id: 'b2b-blonda-320', categoria: 'Blondas', nombre: 'Blonda Cara Blanca 320 mm (32 cm)', materialKey: 'mdf_cara_blanca', largoCm: 32, anchoCm: 32, minQty: 6, precioMayoristaUnit: 5800, precioDetalUnit: 8500, minutosEstPorLote: 8 },
  { id: 'b2b-blonda-360', categoria: 'Blondas', nombre: 'Blonda Cara Blanca 360 mm (36 cm)', materialKey: 'mdf_cara_blanca', largoCm: 36, anchoCm: 36, minQty: 6, precioMayoristaUnit: 7200, precioDetalUnit: 10500, minutosEstPorLote: 9 },

  // Toppers Acrílico Color y Espejo (HBD y Números 0–9 completos)
  { id: 'b2b-topper-num-10-color', categoria: 'Toppers Acrílico', nombre: 'Topper Número (0–9) Acrílico Color 10 cm', materialKey: 'acrilico_3mm', largoCm: 10, anchoCm: 12, minQty: 6, precioMayoristaUnit: 5500, precioDetalUnit: 10000, minutosEstPorLote: 6 },
  { id: 'b2b-topper-10', categoria: 'Toppers Acrílico', nombre: 'Topper HBD / Número Acrílico Espejo 10 cm', materialKey: 'acrilico_espejo_dorado', largoCm: 10, anchoCm: 12, minQty: 6, precioMayoristaUnit: 6500, precioDetalUnit: 11000, minutosEstPorLote: 6 },
  { id: 'b2b-topper-12-color', categoria: 'Toppers Acrílico', nombre: 'Topper HBD Acrílico Color 12 cm', materialKey: 'acrilico_3mm', largoCm: 12, anchoCm: 14, minQty: 6, precioMayoristaUnit: 7000, precioDetalUnit: 12000, minutosEstPorLote: 7 },
  { id: 'b2b-topper-12', categoria: 'Toppers Acrílico', nombre: 'Topper HBD / Número Acrílico Espejo 12 cm', materialKey: 'acrilico_espejo_dorado', largoCm: 12, anchoCm: 14, minQty: 6, precioMayoristaUnit: 8000, precioDetalUnit: 13500, minutosEstPorLote: 7 },
  { id: 'b2b-topper-15', categoria: 'Toppers Acrílico', nombre: 'Topper HBD Acrílico Espejo 15 cm', materialKey: 'acrilico_espejo_dorado', largoCm: 15, anchoCm: 16, minQty: 6, precioMayoristaUnit: 10500, precioDetalUnit: 16500, minutosEstPorLote: 8 },
  { id: 'b2b-topper-18-espejo', categoria: 'Toppers Acrílico', nombre: 'Topper HBD Grande Acrílico Espejo 18 cm', materialKey: 'acrilico_espejo_dorado', largoCm: 18, anchoCm: 18, minQty: 6, precioMayoristaUnit: 13500, precioDetalUnit: 21000, minutosEstPorLote: 9 },

  // Letreros Estándar MDF Crudo / Cara Blanca (ordenados por área real: 30×16 < 40×30 < 50×25 < 60×30 cm)
  { id: 'b2b-letrero-30x16-crudo', categoria: 'Letreros MDF', nombre: 'Letrero Estándar MDF 30×16 cm (480 cm²)', materialKey: 'mdf_3mm', largoCm: 30, anchoCm: 16, minQty: 6, precioMayoristaUnit: 6500, precioDetalUnit: 10500, minutosEstPorLote: 8 },
  { id: 'b2b-letrero-30x16-lam', categoria: 'Letreros MDF', nombre: 'Letrero Estándar Cara Blanca 30×16 cm (480 cm²)', materialKey: 'mdf_cara_blanca', largoCm: 30, anchoCm: 16, minQty: 6, precioMayoristaUnit: 8500, precioDetalUnit: 13500, minutosEstPorLote: 8 },
  { id: 'b2b-letrero-40x30-crudo', categoria: 'Letreros MDF', nombre: 'Letrero Estándar MDF 40×30 cm (1.200 cm²)', materialKey: 'mdf_5_5mm', largoCm: 40, anchoCm: 30, minQty: 6, precioMayoristaUnit: 12000, precioDetalUnit: 18000, minutosEstPorLote: 10 },
  { id: 'b2b-letrero-40x30-lam', categoria: 'Letreros MDF', nombre: 'Letrero Estándar Cara Blanca 40×30 cm (1.200 cm²)', materialKey: 'mdf_cara_blanca', largoCm: 40, anchoCm: 30, minQty: 6, precioMayoristaUnit: 15000, precioDetalUnit: 22500, minutosEstPorLote: 10 },
  { id: 'b2b-letrero-50x25-crudo', categoria: 'Letreros MDF', nombre: 'Letrero Estándar MDF 50×25 cm (1.250 cm²)', materialKey: 'mdf_5_5mm', largoCm: 50, anchoCm: 25, minQty: 6, precioMayoristaUnit: 13500, precioDetalUnit: 20500, minutosEstPorLote: 11 },
  { id: 'b2b-letrero-50x25-lam', categoria: 'Letreros MDF', nombre: 'Letrero Estándar Cara Blanca 50×25 cm (1.250 cm²)', materialKey: 'mdf_cara_blanca', largoCm: 50, anchoCm: 25, minQty: 6, precioMayoristaUnit: 16500, precioDetalUnit: 25000, minutosEstPorLote: 11 },
  { id: 'b2b-letrero-60x30-lam', categoria: 'Letreros MDF', nombre: 'Letrero Estándar Laminado 60×30 cm (1.800 cm²)', materialKey: 'mdf_cara_blanca', largoCm: 60, anchoCm: 30, minQty: 6, precioMayoristaUnit: 19500, precioDetalUnit: 29500, minutosEstPorLote: 12 },

  // Pines / Souvenirs Cisneros (70 mm y 90 mm — Corte y Marcado Vectorial, sin grabado raster)
  { id: 'b2b-pin-cisneros-70', categoria: 'Pines', nombre: 'Pin / Souvenir Cisneros 70 mm (MDF Corte/Marcado Vectorial · sin raster)', materialKey: 'mdf_3mm', largoCm: 7, anchoCm: 7, minQty: 12, precioMayoristaUnit: 2800, precioDetalUnit: 5500, minutosEstPorLote: 7 },
  { id: 'b2b-pin-cisneros-90', categoria: 'Pines', nombre: 'Pin / Souvenir Cisneros 90 mm (MDF + Imán · Vectorial sin raster)', materialKey: 'mdf_3mm', largoCm: 9, anchoCm: 9, minQty: 12, precioMayoristaUnit: 3900, precioDetalUnit: 7500, minutosEstPorLote: 9 },
  { id: 'b2b-pin-acrilico', categoria: 'Pines', nombre: 'Pin / Souvenir Acrílico Espejo 70 mm (Corte Vectorial)', materialKey: 'acrilico_espejo_dorado', largoCm: 7, anchoCm: 7, minQty: 12, precioMayoristaUnit: 5500, precioDetalUnit: 9500, minutosEstPorLote: 8 },
];

// 5. ESTRUCTURA UNIFICADA DE 3 TIPOS DE PRODUCTO (Exhibición · Estándar Láser · Personalizado)
export interface VitrinaStockItem extends VitrinaProductItem {}
export type ProductoVitrina = VitrinaProductItem;

export const formatCOP = (amount: number): string =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Math.round(amount || 0));

export function formatExactCOP(amount: number): string {
  return `$${Math.round(amount || 0).toLocaleString('es-CO')} COP`;
}

export function formatMinuteRateCOP(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasDecimals = Math.abs(safe - Math.round(safe)) >= 0.01;
  return `$${safe.toLocaleString('es-CO', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })} COP`;
}

export function findSuggestedUnitsForCustomMinimum(
  currentQty: number,
  evaluateTotalForQty: (qty: number) => number,
  currentTotal: number,
  thresholdCop = CUSTOM_ORDER_MIN_THRESHOLD_COP
): number {
  const safeCurrentQty = Math.max(1, Math.round(currentQty || 1));
  if (currentTotal >= thresholdCop) return safeCurrentQty;

  const maxSearch = Math.min(500, safeCurrentQty + 100);
  for (let n = safeCurrentQty + 1; n <= maxSearch; n += 1) {
    if (evaluateTotalForQty(n) >= thresholdCop) {
      return n;
    }
  }
  const unitApprox = Math.max(500, Math.round(currentTotal / safeCurrentQty));
  return Math.max(safeCurrentQty + 1, Math.ceil(thresholdCop / unitApprox));
}

export function buildLowCustomQuoteAlertMessage(calculatedAmount: number): string {
  return `⚠️ Cotización de personalizado baja (${formatExactCOP(calculatedAmount)}). El mínimo de producción a medida es de $10.000 COP por costos de alistamiento.`;
}

export function buildLowCustomQuoteWhatsAppScript(
  calculatedAmount: number,
  suggestedUnits: number
): string {
  const safeN = Math.max(2, Math.round(suggestedUnits || 2));
  return `¡Hola! Tu pedido personalizado da ${formatExactCOP(calculatedAmount)}. Por preparación de archivo y montaje de máquina, el valor mínimo para trabajos personalizados es de $10.000 COP. Te sugerimos llevar ${safeN} unidades de este diseño para completar el pedido o elegir una de nuestras opciones disponibles en la vitrina.`;
}

/** Resuelve el precio unitario según la escala mayorista (1, 12, 25, 50, 100 uds) */
export function resolveTieredUnitPrice(
  item: Pick<VitrinaProductItem, 'precioBase' | 'preciosEscalonados'>,
  quantity: number
): { unitPrice: number; appliedTierLabel?: string } {
  const safeQty = Math.max(1, Math.round(quantity || 1));
  const tiers = (item.preciosEscalonados || [])
    .slice()
    .sort((a, b) => b.minQty - a.minQty);

  for (const tier of tiers) {
    if (safeQty >= tier.minQty && tier.unitPrice > 0) {
      return {
        unitPrice: tier.unitPrice,
        appliedTierLabel: tier.label || `Desde ${tier.minQty} uds`,
      };
    }
  }
  return { unitPrice: item.precioBase };
}

/** Resuelve la imagen de respaldo visual según categoría si el ítem no tiene foto Base64 cargada */
export function resolveProductFallbackImage(item: Partial<VitrinaProductItem>): string {
  if (item.imageUrl) return item.imageUrl;
  const text = `${item.nombre || ''} ${item.categoria || ''} ${item.categoriaMayorista || ''}`.toLowerCase();
  if (text.includes('blonda') || text.includes('base torta') || text.includes('reposter')) {
    if (text.includes('topper') || text.includes('hbd') || text.includes('número') || text.includes('numero')) {
      return STOREFRONT_DEFAULT_IMAGES.topper;
    }
    return STOREFRONT_DEFAULT_IMAGES.blondas;
  }
  if (text.includes('topper') || text.includes('hbd') || text.includes('acrílico') || text.includes('acrilico')) {
    return STOREFRONT_DEFAULT_IMAGES.topper;
  }
  if (text.includes('souvenir') || text.includes('cisneros') || text.includes('pin') || text.includes('llavero') || text.includes('imán') || text.includes('iman')) {
    return STOREFRONT_DEFAULT_IMAGES.souvenirs;
  }
  return STOREFRONT_DEFAULT_IMAGES.letrero;
}

export const PRODUCTOS_VITRINA_INICIALES: VitrinaProductItem[] = [
  // TIPO 1: EXHIBICIÓN / VITRINA (Entrega inmediata · bloquea al llegar a 0)
  {
    id: 'vit-exh-topper-hbd',
    nombre: 'Topper "Happy Birthday" Acrílico Espejo Dorado',
    categoria: 'Vitrina · Repostería',
    productType: 'exhibicion',
    categoriaMayorista: 'exhibicion',
    precioBase: 14000,
    stockExhibido: 14,
    stockMinimo: 4,
    dimensiones: '14 × 15 cm · Acrílico Espejo 2mm',
    tiempoEntregaEstimado: 'Entrega inmediata',
    descripcion: 'Listo para recoger en mostrador SJ Creative Cisneros o envío hoy.',
    imageUrl: STOREFRONT_DEFAULT_IMAGES.topper,
    materialKey: 'acrilico_espejo_dorado',
    visibleEnPortal: true,
    isBodegazo: false,
  },
  {
    id: 'vit-exh-llavero-cisneros',
    nombre: 'Imán / Llavero Recuerdo de Cisneros (Madera Grabada)',
    categoria: 'Vitrina · Souvenirs',
    productType: 'exhibicion',
    categoriaMayorista: 'exhibicion',
    precioBase: 7500,
    stockExhibido: 26,
    stockMinimo: 8,
    dimensiones: '7 × 7 cm · MDF 3mm Grabado HD',
    tiempoEntregaEstimado: 'Entrega inmediata',
    descripcion: 'Diseños emblemáticos del ferrocarril y café de Cisneros en exhibición.',
    imageUrl: STOREFRONT_DEFAULT_IMAGES.souvenirs,
    materialKey: 'mdf_3mm',
    visibleEnPortal: true,
    isBodegazo: false,
  },
  {
    id: 'vit-exh-letrero-bienvenidos',
    nombre: 'Letrero Decorativo "Bienvenidos" Doble Capa',
    categoria: 'Vitrina · Decoración',
    productType: 'exhibicion',
    categoriaMayorista: 'exhibicion',
    precioBase: 32000,
    stockExhibido: 4,
    stockMinimo: 2,
    dimensiones: '40 × 22 cm · MDF 5.5mm + Acrílico Negro',
    tiempoEntregaEstimado: 'Entrega inmediata',
    descripcion: 'Pieza decorativa terminada lista para colgar en negocio o vivienda.',
    imageUrl: STOREFRONT_DEFAULT_IMAGES.letrero,
    materialKey: 'mdf_5_5mm',
    visibleEnPortal: true,
    isBodegazo: false,
  },
  {
    id: 'vit-exh-blonda-24',
    nombre: 'Blonda Calada Cara Blanca 24 cm (Unidad Vitrina)',
    categoria: 'Vitrina · Repostería',
    productType: 'exhibicion',
    categoriaMayorista: 'exhibicion',
    precioBase: 5000,
    stockExhibido: 20,
    stockMinimo: 6,
    dimensiones: '240 mm diámetro · MDF Cara Blanca 3mm',
    tiempoEntregaEstimado: 'Entrega inmediata',
    descripcion: 'Base rígida calada en láser lista para entrega inmediata en almacén.',
    imageUrl: STOREFRONT_DEFAULT_IMAGES.blondas,
    materialKey: 'mdf_cara_blanca',
    visibleEnPortal: true,
    isBodegazo: false,
  },

  // TIPO 2: CATÁLOGO ESTÁNDAR / MAYORISTA (Carril 1 · Sin tarifa de diseño · Precios escalonados)
  {
    id: 'est-blondas-140-200',
    nombre: 'Blondas Repostería Caladas 140 a 200 mm',
    categoria: 'Repostería · Mayorista',
    productType: 'estandar_laser',
    categoriaMayorista: 'reposteria',
    precioBase: 3200,
    stockExhibido: 18,
    stockMinimo: 12,
    dimensiones: '140 / 160 / 180 / 200 mm · MDF 3mm',
    tiempoEntregaEstimado: '24 a 48 horas hábiles',
    descripcion: 'Plantillas propias listas para corte en serie. Sin recargo de diseño.',
    imageUrl: STOREFRONT_DEFAULT_IMAGES.blondas,
    materialKey: 'mdf_3mm',
    preciosEscalonados: [
      { minQty: 6, unitPrice: 2200, label: 'Pack 6+' },
      { minQty: 12, unitPrice: 1700, label: 'Docena (12+)' },
      { minQty: 50, unitPrice: 1400, label: 'Pack 50+' },
      { minQty: 100, unitPrice: 1250, label: 'Mayorista 100+' },
    ],
    visibleEnPortal: true,
    isBodegazo: false,
  },
  {
    id: 'est-blondas-240-280',
    nombre: 'Blondas Repostería Medianas 240 a 280 mm',
    categoria: 'Repostería · Mayorista',
    productType: 'estandar_laser',
    categoriaMayorista: 'reposteria',
    precioBase: 5500,
    stockExhibido: 0,
    stockMinimo: 6,
    dimensiones: '240 / 260 / 280 mm · MDF 3mm / Cara Blanca',
    tiempoEntregaEstimado: '24 a 48 horas hábiles',
    descripcion: 'Bases medianas para tortas en MDF 3mm o Cara Blanca listas para corte en serie.',
    imageUrl: STOREFRONT_DEFAULT_IMAGES.blondas,
    materialKey: 'mdf_cara_blanca',
    preciosEscalonados: [
      { minQty: 6, unitPrice: 4300, label: 'Pack 6+' },
      { minQty: 12, unitPrice: 3800, label: 'Docena (12+)' },
      { minQty: 50, unitPrice: 3200, label: 'Pack 50+' },
      { minQty: 100, unitPrice: 3000, label: 'Mayorista 100+' },
    ],
    visibleEnPortal: true,
    isBodegazo: false,
  },
  {
    id: 'est-blondas-300-360',
    nombre: 'Blondas Repostería Grandes 300 a 360 mm (Cara Blanca)',
    categoria: 'Repostería · Mayorista',
    productType: 'estandar_laser',
    categoriaMayorista: 'reposteria',
    precioBase: 8500,
    stockExhibido: 0,
    stockMinimo: 6,
    dimensiones: '300 / 320 / 360 mm · MDF Cara Blanca',
    tiempoEntregaEstimado: '24 a 48 horas hábiles',
    descripcion: 'Bases grandes reforzadas para tortas de pisos en MDF Cara Blanca con precio calibrado para volumen.',
    imageUrl: STOREFRONT_DEFAULT_IMAGES.blondas,
    materialKey: 'mdf_cara_blanca',
    preciosEscalonados: [
      { minQty: 6, unitPrice: 7200, label: 'Pack 6+' },
      { minQty: 12, unitPrice: 6500, label: 'Docena (12+)' },
      { minQty: 50, unitPrice: 5400, label: 'Pack 50+' },
      { minQty: 100, unitPrice: 4900, label: 'Mayorista 100+' },
    ],
    visibleEnPortal: true,
    isBodegazo: false,
  },
  {
    id: 'est-pines-cisneros-70',
    nombre: 'Pines y Souvenirs Cisneros 70 mm (Corte y Marcado Vectorial)',
    categoria: 'Souvenirs · Mayorista',
    productType: 'estandar_laser',
    categoriaMayorista: 'souvenirs',
    precioBase: 5500,
    stockExhibido: 12,
    stockMinimo: 12,
    dimensiones: '70 mm diámetro · MDF 3mm Vectorial',
    tiempoEntregaEstimado: '24 a 48 horas hábiles',
    descripcion: 'Imanes, llaveros y pines turísticos con motivos de Cisneros y café. Aplica para corte y marcado vectorial rápido (sin grabado raster).',
    imageUrl: STOREFRONT_DEFAULT_IMAGES.souvenirs,
    materialKey: 'mdf_3mm',
    preciosEscalonados: [
      { minQty: 6, unitPrice: 3400, label: 'Pack 6+' },
      { minQty: 12, unitPrice: 2800, label: 'Docena (12+)' },
      { minQty: 50, unitPrice: 2200, label: 'Pack 50+' },
      { minQty: 100, unitPrice: 1950, label: 'Mayorista 100+' },
    ],
    visibleEnPortal: true,
    isBodegazo: false,
  },
  {
    id: 'est-pines-cisneros-90',
    nombre: 'Souvenirs Cisneros 90 mm con Imán / Herraje (Vectorial)',
    categoria: 'Souvenirs · Mayorista',
    productType: 'estandar_laser',
    categoriaMayorista: 'souvenirs',
    precioBase: 7500,
    stockExhibido: 0,
    stockMinimo: 12,
    dimensiones: '90 mm · MDF 3mm + Imán Neodimio / Argolla',
    tiempoEntregaEstimado: '24 a 48 horas hábiles',
    descripcion: 'Formato grande ideal para tiendas de recuerdos, cafés y hoteles. Aplica para corte y marcado vectorial (sin grabado raster).',
    imageUrl: STOREFRONT_DEFAULT_IMAGES.souvenirs,
    materialKey: 'mdf_3mm',
    preciosEscalonados: [
      { minQty: 6, unitPrice: 4600, label: 'Pack 6+' },
      { minQty: 12, unitPrice: 3900, label: 'Docena (12+)' },
      { minQty: 50, unitPrice: 3200, label: 'Pack 50+' },
      { minQty: 100, unitPrice: 2900, label: 'Mayorista 100+' },
    ],
    visibleEnPortal: true,
    isBodegazo: false,
  },
  {
    id: 'est-toppers-hbd-numeros',
    nombre: 'Toppers HBD y Números Acrílico Espejo (Pack Repostería)',
    categoria: 'Repostería · Mayorista',
    productType: 'estandar_laser',
    categoriaMayorista: 'reposteria',
    precioBase: 13500,
    stockExhibido: 8,
    stockMinimo: 6,
    dimensiones: '12 × 14 cm · Dorado / Plata / Oro Rosa',
    tiempoEntregaEstimado: '24 a 48 horas hábiles',
    descripcion: 'Colección estándar de Happy Birthday y números 0–9 en acrílico espejo.',
    imageUrl: STOREFRONT_DEFAULT_IMAGES.topper,
    materialKey: 'acrilico_espejo_dorado',
    preciosEscalonados: [
      { minQty: 6, unitPrice: 9200, label: 'Pack 6+' },
      { minQty: 12, unitPrice: 8000, label: 'Docena (12+)' },
      { minQty: 50, unitPrice: 6500, label: 'Pack 50+' },
      { minQty: 100, unitPrice: 5900, label: 'Mayorista 100+' },
    ],
    visibleEnPortal: true,
    isBodegazo: false,
  },
  {
    id: 'est-letreros-30x16-60x30',
    nombre: 'Letreros Comerciales Estándar (30×16 a 60×30 cm)',
    categoria: 'Decoración · Mayorista',
    productType: 'estandar_laser',
    categoriaMayorista: 'decoracion',
    precioBase: 18500,
    stockExhibido: 0,
    stockMinimo: 3,
    dimensiones: '30×16 / 45×25 / 60×30 cm · MDF / Cara Blanca',
    tiempoEntregaEstimado: '24 a 48 horas hábiles',
    descripcion: 'Señalética comercial (Abierto/Cerrado, WiFi, Baños, Bienvenidos) en plantillas listas.',
    imageUrl: STOREFRONT_DEFAULT_IMAGES.letrero,
    materialKey: 'mdf_cara_blanca',
    preciosEscalonados: [
      { minQty: 6, unitPrice: 13500, label: 'Pack 6+' },
      { minQty: 12, unitPrice: 11500, label: 'Docena (12+)' },
      { minQty: 50, unitPrice: 9500, label: 'Pack 50+' },
      { minQty: 100, unitPrice: 8800, label: 'Mayorista 100+' },
    ],
    visibleEnPortal: true,
    isBodegazo: false,
  },
];
