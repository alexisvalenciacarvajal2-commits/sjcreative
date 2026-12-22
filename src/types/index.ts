export type NegocioId = 'sj_creative' | 'el_artesano';
export type BusinessDivision = NegocioId | 'sj_creative_laser' | 'artesano_carpinteria' | 'mixto' | 'general';

export type WorkstationProfile =
  | 'dueno'
  | 'mostrador'
  | 'operador_laser'
  | 'auxiliar_carpinteria'
  | 'admin_tecnico';

export type AccessProfile =
  | 'gerencia'
  | 'sj'
  | 'artesano'
  | 'dueno'
  | 'mostrador'
  | 'operador_laser'
  | 'auxiliar_carpinteria'
  | 'admin_tecnico';

export interface UserAccessProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  staffId?: string;
  profile: AccessProfile;
  allowedBusinesses: NegocioId[];
  active: boolean;
  updatedAt?: string;
}

export type UserRole =
  | 'perfil_maestro'
  | 'gerencia'
  | 'asesor_ventas'
  | 'operador_laser'
  | 'maestro_corte'
  | 'carpintero_jefe'
  | 'auxiliar_taller';

export type PermissionKey =
  | 'pedidos.crear'
  | 'pedidos.ver_todos'
  | 'pedidos.editar_inline'
  | 'ot.delegar_artesano'
  | 'ot.operar_laser'
  | 'ot.operar_carpinteria'
  | 'inventario.gestionar'
  | 'finanzas.libros_duales'
  | 'compras.unificadas'
  | 'rrhh.roles_dinamicos'
  | 'asistencia.marcar';

export interface DynamicRole {
  id: string;
  name: string;
  isMaster: boolean;
  allowedBusinesses: NegocioId[];
  permissions: PermissionKey[];
  ownerUid?: string;
  memberUids?: string[];
  updatedAt?: string;
}

export interface StaffMember {
  id: string;
  name: string;
  documentId?: string;          // Cédula / documento único para terminal móvil
  isMobileOperator?: boolean;   // Habilita flujo móvil 100% operativo
  expectedStartTime?: string;   // Hora esperada de entrada 'HH:mm' (default '08:00')
  role: UserRole;
  roleId: string;
  roleTitle: string;
  location: 'Almacén SJ CREATIVE' | 'Taller Creativo El Artesano (Al frente)';
  businessScope: NegocioId | 'ambos';
  specialty: string;
  phone: string;
  email: string;
  avatar: string;
  pinCode: string;
  hourlyRate: number;
  salaryBase: number;
  hoursWorkedMonth: number;
  completedOrdersCount: number;
  performanceScore: number;
  active: boolean;
  status: 'activo' | 'vacaciones' | 'licencia';
  ownerUid?: string;
  memberUids?: string[];
}

export interface WorkerMobileSession {
  staffId: string;
  staffName: string;
  documentId: string;
  roleTitle: string;
  businessScope: NegocioId | 'ambos';
  sede: 'almacen_sj' | 'taller_artesano';
  attendanceId: string;
  shiftStatus: 'activo' | 'en_almuerzo';
  loggedInAtIso: string;
}

export interface AttendanceBreak {
  id: string;
  type: 'almuerzo' | 'pausa_activa';
  startIso: string;
  endIso?: string;
  minutes: number;
}

export interface AttendanceRecord {
  id: string;
  staffId: string;
  staffName: string;
  documentId?: string;
  date: string; // YYYY-MM-DD
  clockInIso: string;
  clockOutIso?: string;
  status?: 'activo' | 'en_almuerzo' | 'cerrado' | 'pendiente_revision';
  breaks?: AttendanceBreak[];
  totalBreakMinutes?: number;
  lateMinutes?: number;
  punctuality?: 'a_tiempo' | 'retardo';
  source?: 'mobile_pwa' | 'desktop_hr';
  netHours: number;
  sede: 'almacen_sj' | 'taller_artesano';
  note?: string;
  ownerUid?: string;
  memberUids?: string[];
}

export type MaterialCategory =
  | 'Acrílico'
  | 'MDF'
  | 'Tablero_Carpinteria'
  | 'Madera'
  | 'Herrajes/Insumos'
  | 'Acabados/Laca'
  | 'Otros';

export interface Material {
  id: string;
  name: string;
  category: MaterialCategory;
  negocioId: NegocioId;
  thicknessMm: number;
  sheetWidthMm: number;
  sheetHeightMm: number;
  unitCost: number;
  unitLabel: 'pliego' | 'metro' | 'unidad' | 'galon';
  stockQty: number;
  minStockAlert: number;
  supplier: string;
  color?: string;
  notes?: string;
  monthlyConsumptionM2?: number;
  ownerUid?: string;
  memberUids?: string[];
}

export interface Offcut {
  id: string;
  materialId: string;
  materialName: string;
  category: MaterialCategory;
  negocioId: NegocioId;
  thicknessMm: number;
  widthMm: number;
  heightMm: number;
  locationShelf: string;
  status: 'disponible' | 'usado' | 'reservado';
  dateAdded: string;
  notes?: string;
  ownerUid?: string;
  memberUids?: string[];
}

export interface Machine {
  id: 'ruijie-1390';
  name: string;
  model: string;
  controller: string;
  software: string;
  negocioId: 'sj_creative';
  bedWidthMm: number;
  bedHeightMm: number;
  powerWatts: number;
  hourlyRate: number;
  status: 'disponible' | 'en_operacion' | 'mantenimiento';
  currentJobFolio?: string;
  tubeHours: number;
  maxTubeHours: number;
  maintenanceCycleMinutes?: number;
  weightedMaintenanceMinutes?: number;
  weightedTubeHours?: number;
  lastPreventiveResetIso?: string;
  lastMaintenanceDate: string;
  notes: string;
}

export interface LaserParameter {
  id: string;
  machineId: 'ruijie-1390';
  materialId?: string;
  materialName: string;
  thicknessMm: number;
  operation: 'corte' | 'grabado_linea' | 'grabado_relleno';
  powerPercent: number;
  speedMmS: number;
  passes: number;
  airAssist: 'alto' | 'suave' | 'apagado';
  notes: string;
  ownerUid?: string;
  memberUids?: string[];
}

export interface Client {
  id: string;
  name: string;
  company?: string;
  phone: string;
  email: string;
  taxId?: string;
  notes?: string;
  ordersCount: number;
  totalSpent: number;
  createdAt: string;
  nextFollowUpDate?: string;
  followUpStatus?: 'al_dia' | 'pendiente_recordatorio' | 'postventa';
  ownerUid?: string;
  memberUids?: string[];
}

export interface ReferencePhoto {
  id: string;
  name: string;
  url: string; // Compressed JPEG Data URL
  uploadedAt: string;
}

export type EdgeBandType = 'none' | 'delgado_045' | 'grueso_2mm';

export interface DespiecePiece {
  id: string;
  pieceName: string;
  materialName: string;
  quantity: number;
  lengthMm: number;
  widthMm: number;
  thicknessMm: number;
  respectGrain: boolean;
  edges: {
    l1: boolean;
    l2: boolean;
    a1: boolean;
    a2: boolean;
  };
  edgeTypes?: {
    l1: EdgeBandType;
    l2: EdgeBandType;
    a1: EdgeBandType;
    a2: EdgeBandType;
  };
}

export interface CarpentryDespiece {
  source: 'manual' | 'sketchcut';
  pieces: DespiecePiece[];
  cutPieceIds?: string[];
  componentsCost: {
    woodAndBoards: number;
    hardware: number;
    lacquerAndFinish: number;
    estimatedLaborHours: number;
    laborHourlyRate: number;
    marginPercent: number;
    suggestedTotal: number;
  };
  actualLaborHours?: number;
  notes?: string;
}

export interface QuoteItem {
  id: string;
  description: string;
  materialId?: string;
  materialName: string;
  thicknessMm: number;
  operation: 'corte_laser' | 'grabado_linea' | 'grabado_relleno' | 'carpinteria_medida';
  widthMm: number;
  heightMm: number;
  quantity: number;
  perimeterMeters: number;
  estimatedMinutes: number;
  materialCost: number;
  machineCost: number;
  unitPrice: number;
  subtotal: number;
  /** Subtotal variable sin alistamiento ni piso mínimo (para consolidar carritos multipieza Carril 2) */
  variableSubtotal?: number;
  lane?: 'estandar_mayorista' | 'estandar_catalogo' | 'personalizado_detal';
}

export interface Quote {
  id: string;
  folio: string;
  orderNumber: string;
  origen: 'mostrador' | 'portal_cliente';
  negocioResponsable: NegocioId;
  clientId: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  title: string;
  date: string;
  validUntil: string;
  promiseDate: string;
  promiseTime: string;
  referencePhotos?: ReferencePhoto[];
  items: QuoteItem[];
  carpentryDespiece?: CarpentryDespiece;
  laserDetails?: WorkOrder['laserDetails'];
  setupFee: number;
  designFee: number;
  wasteMarginPercent: number;
  profitMarginPercent: number;
  discountPercent: number;
  subtotal: number;
  taxPercent: number;
  taxAmount: number;
  total: number;
  depositRequiredPercent: number;
  notes: string;
  status: 'pendiente' | 'borrador' | 'enviada' | 'aprobada' | 'descartada' | 'rechazada';
  estimatedDays: number;
  materialKey?: string;
  linkedOrderId?: string;
  linkedOrderNumber?: string;
  approvedAtIso?: string;
  clientSpecsApproved?: boolean;
  ownerUid?: string;
  memberUids?: string[];
}

export type WorkOrderStatus =
  | 'pendiente_validacion_abono'
  | 'pendiente_delegacion'
  | 'en_cola'
  | 'anticipo_recibido'
  | 'esperando_material'
  | 'preparacion_dxf'
  | 'despiece_manual'
  | 'mecanizado'
  | 'carpinteria_ensamble'
  | 'acabados'
  | 'listo_entrega'
  | 'entregado'
  | 'cancelado';

export type WorkOrderPriority = 'baja' | 'normal' | 'alta' | 'urgente';

export type PaymentMethod =
  | 'efectivo'
  | 'consignacion'
  | 'transferencia'
  | 'nequi_daviplata'
  | 'tarjeta';

export interface PaymentRecord {
  id: string;
  amount: number;
  method: PaymentMethod;
  dateIso: string;
  registeredBy: string;
  referenceCode?: string;
  note?: string;
  receiptUrl?: string; // Compressed JPEG Data URL for bank deposits / transfers
  receiptName?: string;
}

export interface AuditEntry {
  timestampIso: string;
  userName: string;
  field: string;
  oldValue: string;
  newValue: string;
}

export type TaskPauseReason =
  | 'falta_material'
  | 'esperando_cliente'
  | 'mantenimiento'
  | 'almuerzo'
  | 'otro';

export interface TaskWorkSession {
  id: string;
  workerId: string;
  workerName: string;
  startedAtIso: string;
  endedAtIso?: string;
  durationSeconds: number;
  pauseReason?: TaskPauseReason;
  pauseNote?: string;
}

export interface TaskExecutionTracking {
  state: 'pendiente' | 'en_proceso' | 'pausada' | 'terminada';
  activeSessionStartedAtIso?: string;
  activeWorkerId?: string;
  activeWorkerName?: string;
  totalWorkedSeconds: number;
  lastPauseReason?: TaskPauseReason;
  lastPauseNote?: string;
  completedAtIso?: string;
  completedByWorkerId?: string;
  completedByWorkerName?: string;
  sessions: TaskWorkSession[];
}

export interface WorkOrder {
  id: string;
  orderNumber: string;
  folio: string;
  quoteId?: string;
  origen: 'mostrador' | 'portal_cliente' | 'interno_artesano';
  negocioResponsable: NegocioId;
  thumbnailType: 'box' | 'text' | 'image' | 'laser';
  thumbnailText?: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  title: string;
  detailSpecs: string;
  description: string;
  machineId: string;
  machineName: string;
  materialSpecs: string;
  quantity: number;
  priority: WorkOrderPriority;
  status: WorkOrderStatus;
  alertLabel?: string;
  totalAmount: number;
  depositPaid: number;
  balanceDue: number;
  internalTransferRateCop?: number; // Campo privado de cruce inter-empresas (oculto a operarios)
  promiseDate: string;
  promiseTime: string;
  createdAt: string;
  completedAt?: string;
  operatorNotes?: string;
  assignedWorkerId?: string;
  assignedWorkerName?: string;
  delegatedBy?: string;
  referencePhotos?: ReferencePhoto[];
  vitrinaReservedItems?: Array<{ productId: string; quantity: number }>;
  vitrinaStockRestored?: boolean;
  paymentRecords?: PaymentRecord[];
  taskTracking?: TaskExecutionTracking;
  auditTrail?: AuditEntry[];

  laserDetails?: {
    lightBurnFile?: string;
    dxfFileReady: boolean;
    powerPercent: number;
    speedMmS: number;
    passes: number;
    tubeMinutesLogged: number;
    materialIdUsed?: string;
    sheetsUsed: number;
    scrapWastePercent: number;
    cuttingCompleted: boolean;
    airPressureBar: number;
    reportedWasteNote?: string;
    widthCm?: number;
    heightCm?: number;
    processes?: string[]; // e.g. ['CORTE · 2 pasadas', 'MARCADO', 'GRABADO', 'LAMINADO']
    estimatedMinutes?: number;
    materialKey?: string;
    inventoryDeductedAt?: string;
    usedOffcutId?: string;
    usedOffcutLabel?: string;
    batchId?: string;
    batchLabel?: string;
    attachedSvg?: {
      filename: string;
      svgContent: string;
      widthMm: number;
      heightMm: number;
      attachedAtIso: string;
      attachedBy?: string;
    };
  };

  carpentryDespiece?: CarpentryDespiece;

  technicalChecklist: {
    dxfChecked: boolean;
    materialReserved: boolean;
    machineSetup: boolean;
    cutDone: boolean;
    finishCleaned: boolean;
    packagingDone: boolean;
    clientNotified: boolean;
    paidInFull: boolean;
  };

  ownerUid?: string;
  memberUids?: string[];
}

/** Proyección operativa estricta para el celular del trabajador y estación láser (cero precios ni finanzas) */
export type OperationalWorkOrder = Omit<
  WorkOrder,
  'totalAmount' | 'depositPaid' | 'balanceDue' | 'paymentRecords' | 'quoteId' | 'internalTransferRateCop'
>;

export interface WorkshopNotification {
  id: string;
  type: 'orden_lista' | 'falta_material' | 'nueva_asignacion' | 'nuevo_pedido_portal';
  negocioId: NegocioId;
  orderId: string;
  orderNumber: string;
  orderTitle: string;
  clientName: string;
  triggeredByWorkerId: string;
  triggeredByWorkerName: string;
  message: string;
  createdAtIso: string;
  read: boolean;
  ownerUid?: string;
  memberUids?: string[];
}

export interface FinancialTransaction {
  id: string;
  date: string;
  registeredAtTime?: string;
  type:
    | 'ingreso_venta'
    | 'gasto_operativo'
    | 'compra_proveedor'
    | 'pago_nomina'
    | 'retiro_gerencia';
  ledger: NegocioId | 'nomina_consolidada';
  category: string;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentStatus?: 'pagado' | 'pendiente_pago';
  dueDate?: string;
  description: string;
  orderId?: string;
  purchaseId?: string;
  isReceipt?: boolean;
  receiptNumber?: string;
  receiptVendor?: string;
  receiptImageUrl?: string;
  receiptImageName?: string;
  receiptNotes?: string;
  registeredBy: string;
  ownerUid?: string;
  memberUids?: string[];
}

export interface ApprovalRequest {
  id: string;
  kind: 'descuento_especial' | 'compra_laminas';
  status: 'pendiente' | 'aprobada' | 'rechazada';
  requestedBy: string;
  requestedRole: WorkstationProfile;
  requestedAtIso: string;
  title: string;
  details: string;
  amount: number;
  discountPercent?: number;
  materialId?: string;
  materialName?: string;
  quantity?: number;
  resolvedBy?: string;
  resolvedAtIso?: string;
  resolutionNote?: string;
  ownerUid?: string;
  memberUids?: string[];
}

export interface InterCompanyLedgerEntry {
  id: string;
  date: string;
  orderId: string;
  orderNumber: string;
  title: string;
  materialSpecs: string;
  quantity: number;
  fromBusiness: 'el_artesano';
  toBusiness: 'sj_creative';
  materialCost: number;
  machineWearCost: number;
  minMarginPct: number;
  minMarginCost: number;
  totalTransferRate: number;
  status: 'pendiente' | 'conciliado';
  createdBy: string;
  reconciledAtIso?: string;
  ownerUid?: string;
  memberUids?: string[];
}

export interface BlindCashCloseRecord {
  id: string;
  date: string;
  closedAtIso: string;
  closedBy: string;
  countedCash: number;
  countedTransfers: number;
  expectedCash: number;
  expectedTransfers: number;
  cashDiff: number;
  transferDiff: number;
  totalDiff: number;
  notes?: string;
  ownerUid?: string;
  memberUids?: string[];
}

export type LaserScrapReason =
  | 'fallo_archivo'
  | 'fallo_maquina'
  | 'material_defectuoso';

export interface LaserScrapReport {
  id: string;
  date: string;
  reportedAtIso: string;
  reportedBy: string;
  materialId?: string;
  materialName: string;
  widthCm: number;
  heightCm: number;
  areaCm2: number;
  sheetFractionDeducted: number;
  estimatedCostCop: number;
  reason: LaserScrapReason;
  notes?: string;
  ownerUid?: string;
  memberUids?: string[];
}

export interface PurchaseItem {
  materialId: string;
  materialName: string;
  destinoNegocio: NegocioId;
  quantity: number;
  unitCost: number;
  subtotal: number;
}

export interface SupplierPurchase {
  id: string;
  date: string;
  supplier: string;
  invoiceRef?: string;
  totalAmount: number;
  items: PurchaseItem[];
  notes?: string;
  registeredBy: string;
  ownerUid?: string;
  memberUids?: string[];
}

export interface CatalogProduct {
  id: string;
  name: string;
  category: string;
  negocioId: NegocioId;
  basePrice: number;
  estimatedCost: number;
  marginPercent: number;
  leadTimeDays: number;
  description: string;
  materialsIncluded: string;
  ownerUid?: string;
  memberUids?: string[];
}

export interface SjFixedCostsConfig {
  rentMonthly: number; // Arriendo mensual local SJ
  utilitiesMonthly: number; // Energía, agua, internet
  taxesMonthly?: number; // Impuestos (Industria y Comercio)
  payrollMode?: 'actual' | 'legal'; // Alternar nómina actual vs meta legal con prestaciones
  payrollCurrentMonthly?: number; // Nómina mensual actual
  payrollLegalMonthly?: number; // Nómina meta legal con prestaciones
  payrollMonthly: number; // Nómina activa usada en el cálculo
  maintenanceTubeMonthly: number; // Reserva mensual tubo CO2, lente, espejos y chiller
  workingDaysPerMonth?: number; // Días laborales al mes (ej. 26)
  productiveLaserHoursPerDay?: number; // Horas productivas efectivas de corte láser al día (ej. 4 h)
  productiveHoursMonthly: number; // Horas productivas efectivas al mes (dias * horasDia)
  targetMarginPercent: number; // Margen de utilidad neta sobre costo (ej. 45%)
  b2bMarginPercent: number; // Margen mayorista / B2B (ej. 25%)
  minRetailFee: number; // Umbral mínimo de viabilidad para personalizados ($10.000 COP)
  customSetupDesignFee?: number; // Tarifa fija de alistamiento / montaje Carril 2 ($5.000 COP)
  laserMinuteRateCop?: number; // Costo / tarifa por minuto láser ($609,77 base hasta $800/min)
  designQuickFee: number; // Ajuste rápido de texto / vector
  designComplexFee: number; // Vectorización / diseño complejo desde cero
  manualFinishHourlyRate: number; // Valor hora acabado manual (lijado/pintura/pegado)
  customLeadTimeText?: string; // Tiempo estimado para trabajos personalizados
  standardLeadTimeText?: string; // Tiempo estimado para catálogo estándar bajo pedido
}

export type StorefrontProductType = 'exhibicion' | 'estandar_laser' | 'personalizado';

export type WholesaleCategoryKey =
  | 'exhibicion'
  | 'reposteria'
  | 'souvenirs'
  | 'decoracion'
  | 'personalizado';

export interface WholesalePriceTier {
  minQty: number;
  unitPrice: number;
  label?: string;
}

export interface VitrinaProductItem {
  id: string;
  nombre: string;
  categoria: string;
  productType?: StorefrontProductType;
  categoriaMayorista?: WholesaleCategoryKey;
  precioBase: number;
  stockExhibido: number;
  stockMinimo?: number;
  tiempoEntregaEstimado?: string;
  dimensiones?: string;
  descripcion?: string;
  imageUrl?: string;
  materialKey?: string;
  preciosEscalonados?: WholesalePriceTier[];
  visibleEnPortal?: boolean;
  isBodegazo?: boolean;
  ownerUid?: string;
  memberUids?: string[];
}

/** Configuración segura para /portal (sin exponer gastos fijos, costos de lámina ni márgenes internos) */
export interface PublicStorefrontConfig {
  workshopName: string;
  tagline: string;
  phone: string;
  whatsappNumber: string;
  address: string;
  currencySymbol: string;
  paymentBankInfo: string;
  customLeadTimeText: string;
  standardLeadTimeText: string;
  minRetailFee: number;
  publicSetupFee: number;
  publicRatePerMin: number;
  publicMaterialM2SellingRates: Record<
    string,
    {
      nombre: string;
      espesorMm: number;
      sellingRateM2: number;
      laserSpeedMmS: number;
    }
  >;
  workspaceOwnerUid?: string;
  updatedAtIso?: string;
}

export interface PortalCartItem {
  cartItemId: string;
  productType: StorefrontProductType;
  productId?: string;
  nombre: string;
  categoria: string;
  dimensiones?: string;
  materialKey?: string;
  materialLabel?: string;
  widthCm?: number;
  heightCm?: number;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  /** Precio variable de la pieza sin alistamiento ni piso mínimo (para consolidar pedidos personalizados) */
  variableSubtotal?: number;
  includeEngrave?: boolean;
  tiempoEntrega: string;
  especificaciones?: string;
  referencePhoto?: ReferencePhoto;
  imageUrl?: string;
}

export interface PortalOrderSubmissionPayload {
  clientName: string;
  clientPhone: string;
  deliveryMode: 'recoger_taller' | 'domicilio_cisneros' | 'envio_nacional';
  deliveryAddress?: string;
  customerNotes?: string;
  items: PortalCartItem[];
  /** Total consolidado del carrito (aplicando 1 solo alistamiento y piso mínimo en Carril 2) */
  consolidatedTotalAmount?: number;
}

export type MaterialPricingOverridesMap = Record<
  string,
  {
    valorLamina?: number;
    multiplicador?: number;
    multiplicadorMayor?: number;
  }
>;

export interface WorkshopSettings {
  workshopName: string;
  tagline: string;
  taxNumber: string;
  email: string;
  phone: string;
  whatsappNumber: string;
  address: string;
  currencySymbol: string;
  defaultTaxRate: number;
  defaultLaserHourlyRate: number;
  defaultCarpenterHourlyRate: number;
  defaultMarginPercent: number;
  defaultWastePercent: number;
  paymentBankInfo: string;
  termsAndConditions: string;
  stationPinEnabled?: boolean;
  stationPinCode?: string;
  productionMode?: boolean;
  interCompanyMinMarginPct?: number;
  tapacantosWasteFactorPct?: number;
  sjFixedCosts?: SjFixedCostsConfig;
  materialPricingOverrides?: MaterialPricingOverridesMap;
  stationPinHashes?: Partial<
    Record<WorkstationProfile, { salt: string; hash: string; updatedAt?: string }>
  >;
  ownerUid?: string;
  memberUids?: string[];
}
