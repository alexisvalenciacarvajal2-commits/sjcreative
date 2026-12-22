import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AccessProfile,
  ApprovalRequest,
  AttendanceBreak,
  AttendanceRecord,
  AuditEntry,
  BlindCashCloseRecord,
  CarpentryDespiece,
  CatalogProduct,
  Client,
  DynamicRole,
  FinancialTransaction,
  InterCompanyLedgerEntry,
  LaserParameter,
  LaserScrapReason,
  LaserScrapReport,
  Machine,
  Material,
  NegocioId,
  Offcut,
  OperationalWorkOrder,
  PaymentMethod,
  PaymentRecord,
  PermissionKey,
  PortalOrderSubmissionPayload,
  PublicStorefrontConfig,
  Quote,
  ReferencePhoto,
  StaffMember,
  SupplierPurchase,
  TaskExecutionTracking,
  TaskPauseReason,
  TaskWorkSession,
  UserAccessProfile,
  VitrinaProductItem,
  WorkOrder,
  WorkOrderPriority,
  WorkOrderStatus,
  WorkerMobileSession,
  WorkshopNotification,
  WorkshopSettings,
  WorkstationProfile,
} from '../types';
import {
  INITIAL_ATTENDANCE,
  INITIAL_CATALOG_PRODUCTS,
  INITIAL_CLIENTS,
  INITIAL_LASER_PARAMETERS,
  INITIAL_MATERIALS,
  INITIAL_OFFCUTS,
  INITIAL_PURCHASES,
  INITIAL_QUOTES,
  INITIAL_ROLES,
  INITIAL_SETTINGS,
  INITIAL_STAFF,
  INITIAL_TRANSACTIONS,
  INITIAL_WORK_ORDERS,
  RUIJIE_1390_MACHINE,
} from '../data/mockData';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  loginWithGoogle,
  logoutGoogle,
  testFirestoreConnection,
} from '../lib/firebase';
import { assertFirestorePayloadUnderLimit } from '../lib/imageCompressor';

import {
  getRoleMeta,
  normalizeLegacyStationRole,
  StationRoleId,
} from '../lib/rbac/permissions';
import {
  clearPinLockout,
  formatLockoutMinutes,
  generatePinSalt,
  getPinLockoutStatus,
  hashStationPin,
  loadStationPinHashes,
  mergeStationPinHashes,
  recordFailedPinAttempt,
  saveStationPinHashes,
  StationPinHashMap,
  verifyStationPinHash,
} from '../lib/rbac/pinSecurity';
import { idbGetAllCollections, idbSet, idbSetMany } from '../lib/indexedDbStore';
import {
  COLOMBIA_TIMEZONE,
  getColombiaDateIso,
  getColombiaDateOffsetIso,
  getColombiaTimeHHMM,
} from '../lib/dateColombia';
import {
  buildLowCustomQuoteAlertMessage,
  buildPublicStorefrontConfig,
  CUSTOM_ORDER_MIN_THRESHOLD_COP,
  MaterialPricingOverrides,
  PRODUCTOS_VITRINA_INICIALES,
  roundUp500COP,
  saveMaterialPricingOverrides,
} from '../lib/pricing/sjCalculator';

const ENABLE_DEMO_SEED = import.meta.env.VITE_ENABLE_DEMO_SEED === 'true';

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'info' | 'warning' | 'error';
}

export interface QuickAccessSession {
  key: 'stevenson' | 'alexis' | 'wilfran' | 'auxiliar' | 'admin';
  staffId: string;
  displayName: string;
  isOwner: boolean;
  stationRole: WorkstationProfile;
  loggedInAtIso: string;
}

interface WorkshopContextType {
  firebaseUser: User | null;
  quickSession: QuickAccessSession | null;
  isOwnerUser: boolean;
  authReady: boolean;
  dbReady: boolean;
  isSeeding: boolean;
  isMasterUser: boolean;
  profileLoaded: boolean;
  userAccessProfile: UserAccessProfile | null;
  userAccessProfiles: UserAccessProfile[];
  loginWithStation: (
    role: WorkstationProfile,
    pinAttempt?: string,
    options?: { userName?: string }
  ) => Promise<{ ok: boolean; error?: string; session?: QuickAccessSession }>;
  logoutQuickSession: () => Promise<void>;
  getServerAuthHeaders: () => Record<string, string>;
  authError: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  vitrinaItems: VitrinaProductItem[];
  saveVitrinaItem: (item: VitrinaProductItem) => Promise<void>;
  deleteVitrinaItem: (itemId: string) => Promise<void>;
  seedDefaultVitrinaCatalog: () => Promise<void>;
  publicStorefrontConfig: PublicStorefrontConfig;
  submitPublicPortalOrder: (
    payload: PortalOrderSubmissionPayload
  ) => Promise<{ order: WorkOrder; suggestedDeposit: number; whatsappUrl: string }>;
  approvePortalOrderForCutting: (
    orderId: string,
    payment?: {
      amount: number;
      method: PaymentMethod;
      referenceCode?: string;
      receiptUrl?: string;
      receiptName?: string;
    }
  ) => Promise<void>;

  workstationProfile: WorkstationProfile;
  stationPinHashes: StationPinHashMap;
  updateStationPin: (role: StationRoleId, newPin: string) => Promise<{ ok: boolean; error?: string }>;
  switchWorkstationProfile: (
    target: WorkstationProfile,
    pinAttempt?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  approvalRequests: ApprovalRequest[];
  createApprovalRequest: (
    req: Omit<ApprovalRequest, 'id' | 'status' | 'requestedBy' | 'requestedRole' | 'requestedAtIso'>
  ) => ApprovalRequest;
  resolveApprovalRequest: (
    id: string,
    decision: 'aprobada' | 'rechazada',
    note?: string
  ) => void;
  recordManagementWithdrawal: (payload: {
    amount: number;
    reason: string;
    paymentMethod?: PaymentMethod;
  }) => Promise<void>;
  sendInternalLaserOrderFromArtesano: (payload: {
    title: string;
    materialSpecs: string;
    description: string;
    quantity: number;
    promiseDate: string;
    areaCm2?: number;
    estimatedMinutes?: number;
  }) => Promise<WorkOrder>;
  interCompanyEntries: InterCompanyLedgerEntry[];
  reconcileInterCompanyEntry: (id: string) => void;
  blindCashCloses: BlindCashCloseRecord[];
  submitBlindCashClose: (payload: {
    countedCash: number;
    countedTransfers: number;
    notes?: string;
  }) => BlindCashCloseRecord;
  scrapReports: LaserScrapReport[];
  reportLaserScrap: (payload: {
    materialId?: string;
    materialName: string;
    widthCm: number;
    heightCm: number;
    reason: LaserScrapReason;
    notes?: string;
  }) => Promise<LaserScrapReport>;
  weeklyScrapPercent: number;
  assignOffcutToProduction: (payload: {
    offcutId: string;
    usedWidthMm: number;
    usedHeightMm: number;
    contextLabel?: string;
  }) => Promise<{ consumedFully: boolean; remainingLabel?: string }>;
  scheduleArtesanoVisitLead: (payload: {
    clientName: string;
    clientPhone: string;
    address: string;
    projectNotes: string;
    visitDate: string;
  }) => Promise<WorkOrder>;
  exportDatabaseBackup: () => void;
  logLaserMaintenanceMinutes: (minutes: number, avgPowerPct?: number) => void;
  resetLaserMaintenanceCycle: () => void;
  completeLaserOrderFromStation: (
    orderId: string,
    payload: {
      areaCm2: number;
      tubeMinutes: number;
      avgPowerPct?: number;
      materialSpecs?: string;
      notes?: string;
    }
  ) => Promise<void>;
  assignOrderOffcutMetadata: (
    orderId: string,
    offcutMeta: { offcutId: string; offcutLabel: string }
  ) => Promise<void>;
  updateLaserBatchStatus: (payload: {
    orderIds: string[];
    status: 'en_cola' | 'mecanizado';
    batchId?: string;
    batchLabel?: string;
  }) => Promise<void>;
  completeLaserBatchFromStation: (payload: {
    items: Array<{
      orderId: string;
      areaCm2: number;
      tubeMinutes: number;
      avgPowerPct?: number;
      materialSpecs?: string;
      notes?: string;
    }>;
    batchLabel?: string;
    sharedOffcut?: {
      offcutId: string;
      offcutLabel: string;
      usedWidthMm: number;
      usedHeightMm: number;
    };
  }) => Promise<{ completedCount: number; skippedCount: number }>;
  attachSvgToOrder: (
    orderId: string,
    svgPayload: {
      filename: string;
      svgContent: string;
      widthMm: number;
      heightMm: number;
    }
  ) => Promise<boolean>;

  currentUser: StaffMember;
  activeRole: DynamicRole;
  staffMembers: StaffMember[];
  dynamicRoles: DynamicRole[];
  switchStationUser: (staffId: string, pinAttempt?: string) => { ok: boolean; error?: string };
  hasPermission: (perm: PermissionKey) => boolean;
  canAccessBusiness: (negocio: NegocioId) => boolean;

  settings: WorkshopSettings;
  ruijieMachine: Machine;
  laserParams: LaserParameter[];
  materials: Material[];
  offcuts: Offcut[];
  clients: Client[];
  quotes: Quote[];
  workOrders: WorkOrder[];
  catalogProducts: CatalogProduct[];
  attendanceRecords: AttendanceRecord[];
  transactions: FinancialTransaction[];
  purchases: SupplierPurchase[];
  notifications: WorkshopNotification[];
  unreadNotificationsCount: number;

  // Mobile Worker Terminal (PWA)
  mobileSession: WorkerMobileSession | null;
  operationalOrders: OperationalWorkOrder[];
  loginMobileWorker: (documentId: string, pinCode: string) => Promise<{ ok: boolean; error?: string }>;
  toggleLunchBreak: () => Promise<void>;
  endMobileShift: () => Promise<void>;
  startOrderTask: (orderId: string) => Promise<void>;
  pauseOrderTask: (orderId: string, reason: TaskPauseReason, note?: string) => Promise<void>;
  completeOrderTask: (orderId: string) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;

  toast: ToastMessage | null;
  showToast: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: () => void;

  // Actions
  updateSettings: (newSettings: Partial<WorkshopSettings>) => Promise<void>;
  updateRuijieStatus: (patch: Partial<Machine>) => Promise<void>;
  saveLaserParam: (param: Omit<LaserParameter, 'id'> & { id?: string }) => Promise<void>;
  deleteLaserParam: (id: string) => Promise<void>;

  addMaterial: (mat: Omit<Material, 'id'>) => Promise<void>;
  updateMaterialStock: (id: string, deltaQty: number) => Promise<void>;
  updateMaterial: (id: string, patch: Partial<Material>) => Promise<void>;
  addOffcut: (offcut: Omit<Offcut, 'id' | 'dateAdded'>) => Promise<void>;
  useOffcut: (id: string) => Promise<void>;
  applyBoardCutToInventory: (payload: {
    materialId?: string;
    materialName: string;
    thicknessMm: number;
    boardsConsumed: number;
    consumedOffcutIds?: string[];
    retales: Array<{
      largoMm: number;
      anchoMm: number;
      tableroNumero: number;
      areaM2: number;
    }>;
    ordenTrabajoRef: string;
    locationShelf?: string;
  }) => Promise<{
    materialName: string;
    previousStock: number | null;
    newStock: number | null;
    stockInsufficient: boolean;
    boardsDeducted: number;
    retalesReutilizadosCount: number;
    retalesAddedCount: number;
    registeredOffcutIds: string[];
  }>;

  addClient: (client: Omit<Client, 'id' | 'ordersCount' | 'totalSpent' | 'createdAt'>) => Promise<Client>;
  updateClient: (id: string, patch: Partial<Client>) => Promise<void>;

  saveQuote: (quoteData: Omit<Quote, 'id' | 'folio' | 'orderNumber'>) => Promise<Quote>;
  updateQuoteStatus: (id: string, status: Quote['status']) => Promise<void>;
  convertQuoteToWorkOrder: (
    quoteId: string,
    depositPaid: number,
    promiseDate?: string,
    promiseTime?: string,
    paymentInfo?: {
      paymentMethod?: PaymentMethod;
      referenceCode?: string;
      receiptImageUrl?: string;
      receiptImageName?: string;
      workshopNotes?: string;
      clientSpecsApproved?: boolean;
      quoteOverride?: Quote;
    }
  ) => Promise<WorkOrder | null>;

  createDirectOrder: (payload: {
    negocioResponsable: NegocioId;
    quoteId?: string;
    clientId?: string;
    clientName: string;
    clientPhone: string;
    title: string;
    materialSpecs: string;
    description: string;
    quantity: number;
    totalAmount: number;
    depositPaid: number;
    promiseDate: string;
    promiseTime: string;
    priority: WorkOrderPriority;
    paymentMethod?: PaymentMethod;
    referenceCode?: string;
    receiptImageUrl?: string;
    receiptImageName?: string;
    referencePhotos?: ReferencePhoto[];
    carpentryDespiece?: CarpentryDespiece;
    laserDetails?: WorkOrder['laserDetails'];
    clientSpecsApproved?: boolean;
  }) => Promise<WorkOrder>;

  updateOrderInline: (
    id: string,
    patch: Partial<
      Pick<
        WorkOrder,
        | 'promiseDate'
        | 'promiseTime'
        | 'status'
        | 'priority'
        | 'totalAmount'
        | 'depositPaid'
        | 'operatorNotes'
        | 'carpentryDespiece'
        | 'laserDetails'
        | 'description'
        | 'materialSpecs'
        | 'referencePhotos'
        | 'assignedWorkerId'
        | 'assignedWorkerName'
        | 'delegatedBy'
        | 'title'
        | 'quantity'
      >
    >,
    customNote?: string
  ) => Promise<void>;

  assignOrderResponsible: (orderId: string, workerId: string | null) => Promise<void>;
  delegateArtesanoOrder: (orderId: string, workerId: string) => Promise<void>;
  recordPayment: (
    orderId: string,
    amount: number,
    method?: PaymentMethod,
    details?: {
      referenceCode?: string;
      note?: string;
      receiptUrl?: string;
      receiptName?: string;
    }
  ) => Promise<void>;
  attachPaymentReceipt: (
    orderId: string,
    paymentId: string,
    receiptUrl: string,
    receiptName: string
  ) => Promise<void>;
  toggleChecklistItem: (orderId: string, itemKey: keyof WorkOrder['technicalChecklist']) => Promise<void>;
  reportLaserExecution: (
    orderId: string,
    report: {
      materialId?: string;
      sheetsUsed: number;
      tubeMinutes: number;
      wastePercent: number;
      powerPercent: number;
      speedMmS: number;
      passes: number;
      airPressure: number;
      lightBurnFile?: string;
      notes: string;
      markCompleted?: boolean;
    }
  ) => Promise<void>;
  reportCarpentryExecution: (
    orderId: string,
    report: {
      hoursLogged: number;
      notes: string;
      markCompleted?: boolean;
    }
  ) => Promise<void>;
  deleteWorkOrder: (id: string) => Promise<void>;

  clockIn: (staffId: string, sede: 'almacen_sj' | 'taller_artesano', note?: string) => Promise<void>;
  clockOut: (recordId: string, note?: string) => Promise<void>;

  addTransaction: (tx: Omit<FinancialTransaction, 'id' | 'registeredBy'>) => Promise<void>;
  markTransactionPaid: (id: string) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  registerUnifiedPurchase: (purchase: Omit<SupplierPurchase, 'id' | 'registeredBy'>) => Promise<void>;

  saveDynamicRole: (role: DynamicRole) => Promise<void>;
  saveStaffMember: (member: StaffMember) => Promise<void>;
  deleteStaffMember: (staffId: string) => Promise<void>;
  assignUserAccessProfile: (input: {
    uid: string;
    email: string;
    displayName: string;
    profile: AccessProfile;
    staffId?: string;
    active?: boolean;
  }) => Promise<void>;
  removeUserAccessProfile: (uid: string) => Promise<void>;
  syncDriveOrders: (overwriteExisting?: boolean) => Promise<void>;
}

const WorkshopContext = createContext<WorkshopContextType | undefined>(undefined);

function computeAlertLabel(promiseDate: string, status: WorkOrderStatus): string {
  if (status === 'entregado') return 'ENTREGADO';
  if (status === 'pendiente_validacion_abono') return 'VALIDAR ABONO';
  if (status === 'pendiente_delegacion') return 'POR DELEGAR';
  if (status === 'esperando_material') return 'ESPERANDO MATERIAL';
  if (status === 'listo_entrega') return 'LISTO';
  const todayIso = getColombiaDateIso();
  const cleanDue = (promiseDate || '').slice(0, 10);
  const today = new Date(`${todayIso}T12:00:00-05:00`);
  const due = new Date(`${cleanDue}T12:00:00-05:00`);
  if (!cleanDue || Number.isNaN(due.getTime())) return 'PROGRAMADO';
  const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'RETRASADO';
  if (diffDays === 0) return 'HOY';
  if (diffDays === 1) return 'MAÑANA';
  return `${diffDays} días restantes`;
}

function stripUndefined<T extends Record<string, any>>(obj: T): T {
  const clean: Record<string, any> = {};
  Object.keys(obj).forEach((k) => {
    if (obj[k] !== undefined) clean[k] = obj[k];
  });
  return clean as T;
}

const QUICK_SESSION_STORAGE_KEY = 'sj_quick_user_session_v1';
const LOCAL_CACHE_STORAGE_KEY = 'sj_workshop_cache_v1';

function normalizeNameInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function readLocalCache(): Record<string, any> {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export const WorkshopProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const clientIdRef = React.useRef<string>(`cli-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const backendAvailableRef = React.useRef<boolean>(false);
  const serverAuthTokenRef = React.useRef<string | null>(null);
  const mutatedKeysRef = React.useRef<Set<string>>(new Set());
  const initialCache = useMemo(() => readLocalCache(), []);

  // Always require PIN verification on every page entry (never auto-restore from localStorage)
  const [quickSession, setQuickSession] = useState<QuickAccessSession | null>(null);

  useEffect(() => {
    try {
      localStorage.removeItem(QUICK_SESSION_STORAGE_KEY);
      localStorage.removeItem('sj_rbac_station_pins_v1');
    } catch {}
  }, []);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [dbReady, setDbReady] = useState(true);
  const [isSeeding, setIsSeeding] = useState(false);
  const [userAccessProfile, setUserAccessProfile] = useState<UserAccessProfile | null>(null);
  const [userAccessProfiles, setUserAccessProfiles] = useState<UserAccessProfile[]>([]);
  const [profileLoaded, setProfileLoaded] = useState(true);

  const isOwnerUser = Boolean(quickSession?.isOwner || firebaseUser?.email === 'sjcreativev@gmail.com');
  const isMasterUser = isOwnerUser;

  const [dynamicRoles, setDynamicRoles] = useState<DynamicRole[]>(() => initialCache.dynamicRoles || INITIAL_ROLES);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>(() => initialCache.staffMembers || INITIAL_STAFF);
  const [currentStaffId, setCurrentStaffId] = useState<string>(() => quickSession?.staffId || 'user-stevenson');

  const [workstationProfile, setWorkstationProfile] = useState<WorkstationProfile>('dueno');
  const [stationPinHashes, setStationPinHashes] = useState<StationPinHashMap>(() =>
    loadStationPinHashes()
  );
  const [approvalRequests, setApprovalRequests] = useState<ApprovalRequest[]>(() => {
    try {
      const raw = localStorage.getItem('sj_approval_requests_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as ApprovalRequest[];
        if (Array.isArray(parsed)) {
          return parsed.filter((r) => r.id !== 'apr-demo-1');
        }
      }
    } catch {}
    return [];
  });

  const [interCompanyEntries, setInterCompanyEntries] = useState<InterCompanyLedgerEntry[]>(() => {
    try {
      const raw = localStorage.getItem('sj_intercompany_ledger_v1');
      if (raw) return JSON.parse(raw) as InterCompanyLedgerEntry[];
    } catch {}
    return [];
  });

  const [blindCashCloses, setBlindCashCloses] = useState<BlindCashCloseRecord[]>(() => {
    try {
      const raw = localStorage.getItem('sj_blind_cash_closes_v1');
      if (raw) return JSON.parse(raw) as BlindCashCloseRecord[];
    } catch {}
    return [];
  });

  const [scrapReports, setScrapReports] = useState<LaserScrapReport[]>(() => {
    try {
      const raw = localStorage.getItem('sj_laser_scrap_reports_v1');
      if (raw) return JSON.parse(raw) as LaserScrapReport[];
    } catch {}
    return [];
  });

  const [settings, setSettings] = useState<WorkshopSettings>(() => ({
    ...INITIAL_SETTINGS,
    ...(initialCache.settings || {}),
  }));
  const [ruijieMachine, setRuijieMachine] = useState<Machine>(() => ({
    ...RUIJIE_1390_MACHINE,
    ...(initialCache.ruijieMachine || {}),
  }));
  const [laserParams, setLaserParams] = useState<LaserParameter[]>(() => initialCache.laserParams || INITIAL_LASER_PARAMETERS);
  const [materials, setMaterials] = useState<Material[]>(() =>
    initialCache.materials ||
    (ENABLE_DEMO_SEED
      ? INITIAL_MATERIALS
      : INITIAL_MATERIALS.map((m) => ({ ...m, stockQty: 0, monthlyConsumptionM2: 0 })))
  );
  const [offcuts, setOffcuts] = useState<Offcut[]>(() => initialCache.offcuts || (ENABLE_DEMO_SEED ? INITIAL_OFFCUTS : []));
  const [clients, setClients] = useState<Client[]>(() => initialCache.clients || (ENABLE_DEMO_SEED ? INITIAL_CLIENTS : []));
  const [quotes, setQuotes] = useState<Quote[]>(() => initialCache.quotes || (ENABLE_DEMO_SEED ? INITIAL_QUOTES : []));
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>(() => initialCache.workOrders || (ENABLE_DEMO_SEED ? INITIAL_WORK_ORDERS : []));
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>(() => initialCache.catalogProducts || INITIAL_CATALOG_PRODUCTS);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(() => initialCache.attendanceRecords || (ENABLE_DEMO_SEED ? INITIAL_ATTENDANCE : []));
  const [transactions, setTransactions] = useState<FinancialTransaction[]>(() => initialCache.transactions || (ENABLE_DEMO_SEED ? INITIAL_TRANSACTIONS : []));
  const [purchases, setPurchases] = useState<SupplierPurchase[]>(() => initialCache.purchases || (ENABLE_DEMO_SEED ? INITIAL_PURCHASES : []));
  const [notifications, setNotifications] = useState<WorkshopNotification[]>(() => initialCache.notifications || []);
  const [vitrinaItems, setVitrinaItems] = useState<VitrinaProductItem[]>(() => {
    if (Array.isArray(initialCache.vitrinaItems) && initialCache.vitrinaItems.length > 0) {
      return initialCache.vitrinaItems;
    }
    try {
      const raw = localStorage.getItem('sj_vitrina_stock_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed as VitrinaProductItem[];
      }
    } catch {}
    return PRODUCTOS_VITRINA_INICIALES.map((it) => ({ ...it, isBodegazo: false }));
  });

  const [publicStorefrontConfig, setPublicStorefrontConfig] = useState<PublicStorefrontConfig>(() =>
    buildPublicStorefrontConfig({ ...INITIAL_SETTINGS, ...(initialCache.settings || {}) })
  );

  // Subtle Web Audio chime for new real-time portal/ready notifications in Mostrador & Gerencia
  const seenNotifIdsRef = React.useRef<Set<string> | null>(null);
  const playNotificationChime = React.useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(784, now);
      osc1.frequency.setValueAtTime(1046.5, now + 0.12);
      gain1.gain.setValueAtTime(0.001, now);
      gain1.gain.exponentialRampToValueAtTime(0.08, now + 0.03);
      gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.4);
      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 500);
    } catch {
      // Browser autoplay policy safely ignored
    }
  }, []);

  const [mobileSession, setMobileSession] = useState<WorkerMobileSession | null>(() => {
    try {
      const saved = localStorage.getItem('sj_worker_mobile_session');
      return saved ? (JSON.parse(saved) as WorkerMobileSession) : null;
    } catch {
      return null;
    }
  });

  const [toast, setToast] = useState<ToastMessage | null>(null);

  const getServerAuthHeaders = (): Record<string, string> => {
    const token = serverAuthTokenRef.current;
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  // Mantener hashes de PIN sincronizados si llegan desde settings (Firestore / IndexedDB / servidor)
  useEffect(() => {
    if (settings.stationPinHashes && typeof settings.stationPinHashes === 'object') {
      const merged = mergeStationPinHashes(settings.stationPinHashes);
      setStationPinHashes(merged);
      saveStationPinHashes(merged);
    }
  }, [settings.stationPinHashes]);

  // Sincronizar overrides de precios de láminas desde Firestore settings/workshop al motor de cálculo
  useEffect(() => {
    if (settings.materialPricingOverrides && typeof settings.materialPricingOverrides === 'object') {
      saveMaterialPricingOverrides(settings.materialPricingOverrides as MaterialPricingOverrides);
    }
    setPublicStorefrontConfig((prev) => ({
      ...buildPublicStorefrontConfig(settings, prev.workspaceOwnerUid || firebaseUser?.uid),
    }));
  }, [settings, firebaseUser?.uid]);

  // Public Storefront live listeners (for unauthenticated customers browsing /portal)
  useEffect(() => {
    if (firebaseUser) return;
    const unsubs: Array<() => void> = [];
    try {
      unsubs.push(
        onSnapshot(
          doc(db, 'publicStorefront', 'config'),
          (snap) => {
            if (snap.exists()) {
              setPublicStorefrontConfig(snap.data() as PublicStorefrontConfig);
            }
          },
          () => {
            // Public read fallback safely ignored if rules not yet deployed
          }
        ),
        onSnapshot(
          collection(db, 'vitrina'),
          (snap) => {
            if (!snap.empty) {
              setVitrinaItems(snap.docs.map((d) => d.data() as VitrinaProductItem));
            }
          },
          () => {
            // Fallback to local/initial 3-type catalog
          }
        )
      );
    } catch {
      // Offline mode safely uses local catalog
    }
    return () => unsubs.forEach((u) => u());
  }, [firebaseUser]);

  // Trigger subtle audio alert when a new unread portal or ready notification arrives for Mostrador/Gerencia
  useEffect(() => {
    const canHearAlerts =
      workstationProfile === 'dueno' ||
      workstationProfile === 'admin_tecnico' ||
      workstationProfile === 'mostrador';
    if (!seenNotifIdsRef.current) {
      seenNotifIdsRef.current = new Set(notifications.map((n) => n.id));
      return;
    }
    const prevSeen = seenNotifIdsRef.current;
    const newlyArrived = notifications.filter(
      (n) => !n.read && !prevSeen.has(n.id) && (n.type === 'nuevo_pedido_portal' || n.type === 'orden_lista')
    );
    notifications.forEach((n) => prevSeen.add(n.id));
    if (canHearAlerts && newlyArrived.length > 0 && quickSession) {
      playNotificationChime();
    }
  }, [notifications, workstationProfile, quickSession, playNotificationChime]);

  const persistCollection = (collectionKey: string, nextData: any) => {
    mutatedKeysRef.current.add(collectionKey);
    // Persistencia primaria en IndexedDB (alta capacidad para fotos, órdenes, retales y caja)
    void idbSet(collectionKey, nextData);
    // Espejo rápido en localStorage (best-effort)
    try {
      const current = readLocalCache();
      current[collectionKey] = nextData;
      localStorage.setItem(LOCAL_CACHE_STORAGE_KEY, JSON.stringify(current));
    } catch {}
    if (!backendAvailableRef.current || !serverAuthTokenRef.current) return;
    fetch(`/api/workshop/collection/${collectionKey}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
      body: JSON.stringify({ data: nextData, clientId: clientIdRef.current }),
    }).catch(() => {
      // Offline / static Netlify host safely ignored; IndexedDB + Firestore retain changes
    });
  };

  // Hidratar respaldo completo desde IndexedDB al iniciar (recupera datos pesados en móvil incluso si localStorage llenó cuota)
  useEffect(() => {
    let mounted = true;
    idbGetAllCollections().then((cols) => {
      if (!mounted || !cols || Object.keys(cols).length === 0) return;
      const canHydrate = (k: string) => !mutatedKeysRef.current.has(k);
      if (canHydrate('workOrders') && Array.isArray(cols.workOrders)) setWorkOrders(cols.workOrders);
      if (canHydrate('quotes') && Array.isArray(cols.quotes)) setQuotes(cols.quotes);
      if (canHydrate('materials') && Array.isArray(cols.materials)) setMaterials(cols.materials);
      if (canHydrate('offcuts') && Array.isArray(cols.offcuts)) setOffcuts(cols.offcuts);
      if (canHydrate('clients') && Array.isArray(cols.clients)) setClients(cols.clients);
      if (canHydrate('transactions') && Array.isArray(cols.transactions)) setTransactions(cols.transactions);
      if (canHydrate('purchases') && Array.isArray(cols.purchases)) setPurchases(cols.purchases);
      if (canHydrate('settings') && cols.settings && typeof cols.settings === 'object') {
        setSettings((prev) => ({ ...prev, ...cols.settings }));
      }
      if (canHydrate('ruijieMachine') && cols.ruijieMachine && typeof cols.ruijieMachine === 'object') {
        setRuijieMachine((prev) => ({ ...prev, ...cols.ruijieMachine }));
      }
      if (canHydrate('laserParams') && Array.isArray(cols.laserParams)) setLaserParams(cols.laserParams);
      if (canHydrate('staffMembers') && Array.isArray(cols.staffMembers)) setStaffMembers(cols.staffMembers);
      if (canHydrate('dynamicRoles') && Array.isArray(cols.dynamicRoles)) setDynamicRoles(cols.dynamicRoles);
      if (canHydrate('attendanceRecords') && Array.isArray(cols.attendanceRecords)) setAttendanceRecords(cols.attendanceRecords);
      if (canHydrate('catalogProducts') && Array.isArray(cols.catalogProducts)) setCatalogProducts(cols.catalogProducts);
      if (canHydrate('notifications') && Array.isArray(cols.notifications)) setNotifications(cols.notifications);
      if (canHydrate('approvalRequests') && Array.isArray(cols.approvalRequests)) {
        setApprovalRequests(cols.approvalRequests.filter((r: ApprovalRequest) => r.id !== 'apr-demo-1'));
      }
      if (canHydrate('interCompanyEntries') && Array.isArray(cols.interCompanyEntries)) setInterCompanyEntries(cols.interCompanyEntries);
      if (canHydrate('blindCashCloses') && Array.isArray(cols.blindCashCloses)) setBlindCashCloses(cols.blindCashCloses);
      if (canHydrate('scrapReports') && Array.isArray(cols.scrapReports)) setScrapReports(cols.scrapReports);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Sync shared Express server state ONLY when authenticated with server Bearer token (skipped cleanly on static Netlify)
  useEffect(() => {
    if (!quickSession || !serverAuthTokenRef.current) return;
    let active = true;
    let es: EventSource | null = null;

    const applyServerCollections = (cols: Record<string, any>) => {
      if (!active || !cols || typeof cols !== 'object') return;
      if (Array.isArray(cols.workOrders)) setWorkOrders(cols.workOrders);
      if (Array.isArray(cols.quotes)) setQuotes(cols.quotes);
      if (Array.isArray(cols.materials)) setMaterials(cols.materials);
      if (Array.isArray(cols.offcuts)) setOffcuts(cols.offcuts);
      if (Array.isArray(cols.clients)) setClients(cols.clients);
      if (Array.isArray(cols.transactions)) setTransactions(cols.transactions);
      if (Array.isArray(cols.purchases)) setPurchases(cols.purchases);
      if (cols.settings && typeof cols.settings === 'object') setSettings((prev) => ({ ...prev, ...cols.settings }));
      if (cols.ruijieMachine && typeof cols.ruijieMachine === 'object') setRuijieMachine(cols.ruijieMachine);
      if (Array.isArray(cols.laserParams)) setLaserParams(cols.laserParams);
      if (Array.isArray(cols.staffMembers)) setStaffMembers(cols.staffMembers);
      if (Array.isArray(cols.dynamicRoles)) setDynamicRoles(cols.dynamicRoles);
      if (Array.isArray(cols.attendanceRecords)) setAttendanceRecords(cols.attendanceRecords);
      if (Array.isArray(cols.catalogProducts)) setCatalogProducts(cols.catalogProducts);
      if (Array.isArray(cols.notifications)) setNotifications(cols.notifications);
      if (Array.isArray(cols.approvalRequests)) setApprovalRequests(cols.approvalRequests);
      if (Array.isArray(cols.interCompanyEntries)) setInterCompanyEntries(cols.interCompanyEntries);
      if (Array.isArray(cols.blindCashCloses)) setBlindCashCloses(cols.blindCashCloses);
      if (Array.isArray(cols.scrapReports)) setScrapReports(cols.scrapReports);
      void idbSetMany(cols);
      try {
        const merged = { ...readLocalCache(), ...cols };
        localStorage.setItem(LOCAL_CACHE_STORAGE_KEY, JSON.stringify(merged));
      } catch {}
    };

    const fetchServerState = async (): Promise<boolean> => {
      try {
        const res = await fetch('/api/workshop/state', {
          headers: { Accept: 'application/json', ...getServerAuthHeaders() },
        });
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          return false;
        }
        const json = await res.json();
        if (json?.collections) {
          applyServerCollections(json.collections);
        }
        return true;
      } catch {
        return false;
      }
    };

    fetchServerState().then((hasBackend) => {
      if (!active || !hasBackend || !serverAuthTokenRef.current) return;
      backendAvailableRef.current = true;
      try {
        es = new EventSource(`/api/workshop/events?token=${encodeURIComponent(serverAuthTokenRef.current)}`);
        es.onmessage = (evt) => {
          try {
            const msg = JSON.parse(evt.data);
            if (msg?.type === 'collection_updated' && msg.clientId !== clientIdRef.current) {
              fetchServerState();
            }
          } catch {}
        };
      } catch {}
    });

    return () => {
      active = false;
      es?.close();
    };
  }, [quickSession?.stationRole]);

  // Keep currentStaffId synchronized with quickSession
  useEffect(() => {
    if (quickSession?.staffId) {
      setCurrentStaffId(quickSession.staffId);
    }
  }, [quickSession]);

  // Intercambio opcional de token Bearer con Express (en Netlify estático 404 retorna null sin bloquear login)
  const exchangeServerSessionToken = async (
    role: StationRoleId,
    cleanPin: string
  ): Promise<{ token: string | null; serverRejected?: string }> => {
    try {
      const res = await fetch('/api/auth/station-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ role, pin: cleanPin }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.status === 404 || !contentType.includes('application/json')) {
        // Entorno estático Netlify sin Express
        return { token: null };
      }
      const json = await res.json();
      if (!res.ok) {
        return { token: null, serverRejected: json?.error || 'PIN rechazado por el servidor.' };
      }
      return { token: typeof json?.token === 'string' ? json.token : null };
    } catch {
      return { token: null };
    }
  };

  const loginWithStation = async (
    role: WorkstationProfile,
    pinAttempt?: string,
    options?: { userName?: string }
  ): Promise<{ ok: boolean; error?: string; session?: QuickAccessSession }> => {
    const normalizedRole = normalizeLegacyStationRole(role);
    const meta = getRoleMeta(normalizedRole);

    // 1. Verificar bloqueo temporal por intentos fallidos (5 fallos -> 5 min)
    const lockStatus = getPinLockoutStatus(normalizedRole);
    if (lockStatus.locked) {
      return {
        ok: false,
        error: `Estación ${meta.shortLabel} bloqueada temporalmente por 5 intentos fallidos. Espera ${formatLockoutMinutes(lockStatus.remainingMs)}.`,
      };
    }

    // 2. Validar 4 dígitos y hash SHA-256 + sal (Web Crypto API)
    const cleanPin = (pinAttempt || '').replace(/\D/g, '');
    if (cleanPin.length !== 4) {
      return { ok: false, error: 'Ingresa el PIN numérico de 4 dígitos de la estación.' };
    }

    const hashRecord = stationPinHashes[normalizedRole];
    let isLocalHashValid = false;
    try {
      isLocalHashValid = await verifyStationPinHash(normalizedRole, cleanPin, hashRecord);
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Web Crypto API no disponible en este contexto.',
      };
    }
    if (!isLocalHashValid) {
      const failRes = recordFailedPinAttempt(normalizedRole);
      if (failRes.locked) {
        return {
          ok: false,
          error: `Demasiados intentos fallidos. ${meta.shortLabel} bloqueado durante 5 minutos.`,
        };
      }
      return {
        ok: false,
        error: `PIN incorrecto para ${meta.shortLabel}. Intentos restantes: ${failRes.remainingAttempts}.`,
      };
    }

    // 3. Si corre con servidor Express local, obtener token Bearer en memoria
    const srv = await exchangeServerSessionToken(normalizedRole, cleanPin);
    if (srv.token) {
      serverAuthTokenRef.current = srv.token;
      backendAvailableRef.current = true;
    }

    clearPinLockout(normalizedRole);

    const keyMap: Record<WorkstationProfile, QuickAccessSession['key']> = {
      dueno: 'stevenson',
      mostrador: 'alexis',
      operador_laser: 'wilfran',
      auxiliar_carpinteria: 'auxiliar',
      admin_tecnico: 'admin',
    };

    const session: QuickAccessSession = {
      key: keyMap[normalizedRole],
      staffId: meta.staffId,
      displayName: options?.userName?.trim() || meta.testDisplayName,
      isOwner: normalizedRole === 'dueno' || normalizedRole === 'admin_tecnico',
      stationRole: normalizedRole,
      loggedInAtIso: new Date().toISOString(),
    };

    setQuickSession(session);
    setCurrentStaffId(session.staffId);
    setWorkstationProfile(normalizedRole);
    setMobileSession(null);
    try {
      localStorage.removeItem(QUICK_SESSION_STORAGE_KEY);
      localStorage.removeItem('sj_worker_mobile_session');
    } catch {}
    showToast(`Sesión iniciada: ${meta.label}`, 'success');
    return { ok: true, session };
  };

  const logoutQuickSession = async () => {
    serverAuthTokenRef.current = null;
    setQuickSession(null);
    try {
      localStorage.removeItem(QUICK_SESSION_STORAGE_KEY);
      localStorage.removeItem('sj_worker_mobile_session');
    } catch {}
    setMobileSession(null);
    if (firebaseUser) {
      try {
        await logoutGoogle();
      } catch {}
    }
  };

  const showToast = (message: string, type: ToastMessage['type'] = 'info') => {
    const id = `toast-${Date.now()}`;
    setToast({ id, message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  };

  const dismissToast = () => setToast(null);

  // Listen to Firebase Authentication (optional cloud sync)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setUserAccessProfile(null);
        setUserAccessProfiles([]);
        setProfileLoaded(true);
        setDbReady(true);
      } else {
        setProfileLoaded(false);
      }
      setAuthReady(true);
      if (user) {
        await testFirestoreConnection();
      }
    });
    return () => unsub();
  }, []);

  // Load user profile (SJ, Artesano, Gerencia) and seed Firestore if Master Admin
  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;

    const ensureSeededAndSubscribe = async () => {
      const uid = firebaseUser.uid;
      const isMasterEmail = firebaseUser.email === 'sjcreativev@gmail.com';
      const ownership = { ownerUid: uid, memberUids: [uid] };

      try {
        if (isMasterEmail) {
          const masterProfile: UserAccessProfile = {
            id: uid,
            uid,
            email: firebaseUser.email || 'sjcreativev@gmail.com',
            displayName: firebaseUser.displayName || 'Stevenson (Perfil Maestro)',
            staffId: 'user-stevenson',
            profile: 'dueno',
            allowedBusinesses: ['sj_creative', 'el_artesano'],
            active: true,
            updatedAt: new Date().toISOString(),
          };
          await setDoc(doc(db, 'userProfiles', uid), stripUndefined(masterProfile));
          if (!cancelled) {
            setUserAccessProfile(masterProfile);
            setProfileLoaded(true);
          }
        } else {
          const profileSnap = await getDoc(doc(db, 'userProfiles', uid));
          const loadedProfile = profileSnap.exists() ? (profileSnap.data() as UserAccessProfile) : null;
          if (!cancelled) {
            setUserAccessProfile(loadedProfile);
            setProfileLoaded(true);
          }
          if (!loadedProfile?.active) {
            return;
          }
        }

        // En modo producción limpio jamás se siembran ni resucitan datos de demostración
        if (!ENABLE_DEMO_SEED) return;

        const ordersSnap = await getDocs(
          isMasterEmail
            ? collection(db, 'orders')
            : query(collection(db, 'orders'), where('memberUids', 'array-contains', uid))
        );

        if (ordersSnap.empty && !cancelled && isMasterEmail) {
          setIsSeeding(true);
          const batchOps: Array<{ path: string; id: string; data: any }> = [];

          INITIAL_ROLES.forEach((r) => batchOps.push({ path: 'roles', id: r.id, data: { ...r, ...ownership } }));
          INITIAL_STAFF.forEach((s) => batchOps.push({ path: 'staff', id: s.id, data: { ...s, ...ownership } }));
          INITIAL_CATALOG_PRODUCTS.forEach((c) => batchOps.push({ path: 'catalog', id: c.id, data: { ...c, ...ownership } }));
          batchOps.push({ path: 'settings', id: 'workshop', data: { ...INITIAL_SETTINGS, ...ownership } });

          INITIAL_ATTENDANCE.forEach((a) => batchOps.push({ path: 'attendance', id: a.id, data: { ...a, ...ownership } }));
          INITIAL_MATERIALS.forEach((m) => batchOps.push({ path: 'materials', id: m.id, data: { ...m, ...ownership } }));
          INITIAL_OFFCUTS.forEach((o) => batchOps.push({ path: 'offcuts', id: o.id, data: { ...o, ...ownership } }));
          INITIAL_LASER_PARAMETERS.forEach((p) => batchOps.push({ path: 'laserParams', id: p.id, data: { ...p, ...ownership } }));
          INITIAL_WORK_ORDERS.forEach((w) => batchOps.push({ path: 'orders', id: w.id, data: { ...w, ...ownership } }));
          INITIAL_QUOTES.forEach((q) => batchOps.push({ path: 'quotes', id: q.id, data: { ...q, ...ownership } }));
          INITIAL_TRANSACTIONS.forEach((t) => batchOps.push({ path: 'transactions', id: t.id, data: { ...t, ...ownership } }));
          INITIAL_PURCHASES.forEach((p) => batchOps.push({ path: 'purchases', id: p.id, data: { ...p, ...ownership } }));
          INITIAL_CLIENTS.forEach((cl) => batchOps.push({ path: 'clients', id: cl.id, data: { ...cl, ...ownership } }));

          // Commit in chunks of 350 writes
          for (let i = 0; i < batchOps.length; i += 350) {
            const chunk = batchOps.slice(i, i + 350);
            const batch = writeBatch(db);
            chunk.forEach((item) => {
              batch.set(doc(db, item.path, item.id), stripUndefined(item.data));
            });
            await batch.commit();
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'seed_workspace');
      } finally {
        if (!cancelled) {
          setIsSeeding(false);
          setDbReady(true);
        }
      }
    };

    ensureSeededAndSubscribe();
    return () => {
      cancelled = true;
    };
  }, [firebaseUser]);

  // Attach real-time Firestore listeners filtered by WorkstationProfile once authenticated
  useEffect(() => {
    if (!firebaseUser || !profileLoaded) return;
    const uid = firebaseUser.uid;
    const isMasterEmail = firebaseUser.email === 'sjcreativev@gmail.com';
    const rawAccessProfile = userAccessProfile?.active ? userAccessProfile.profile : null;

    if (!isMasterEmail && !rawAccessProfile) {
      return;
    }

    // Resolve normalized WorkstationProfile for strict role-based listener isolation
    const effectiveRole: WorkstationProfile = isMasterEmail
      ? workstationProfile
      : normalizeLegacyStationRole(rawAccessProfile || workstationProfile);

    const canSyncCommercial =
      effectiveRole === 'dueno' ||
      effectiveRole === 'admin_tecnico' ||
      effectiveRole === 'mostrador';
    const canSyncExecutive =
      effectiveRole === 'dueno' || effectiveRole === 'admin_tecnico';
    const canSyncLaser =
      effectiveRole === 'dueno' ||
      effectiveRole === 'admin_tecnico' ||
      effectiveRole === 'mostrador' ||
      effectiveRole === 'operador_laser';

    const isExecutiveViewer =
      isMasterEmail || effectiveRole === 'dueno' || effectiveRole === 'admin_tecnico';
    const stationBusiness: NegocioId =
      effectiveRole === 'auxiliar_carpinteria' ? 'el_artesano' : 'sj_creative';
    const boundStaffId =
      userAccessProfile?.staffId ||
      (effectiveRole === 'mostrador'
        ? 'user-alexis'
        : effectiveRole === 'operador_laser'
          ? 'user-wilfran'
          : effectiveRole === 'auxiliar_carpinteria'
            ? 'user-carlos'
            : 'user-stevenson');

    const makeRef = (colName: string) =>
      isExecutiveViewer
        ? collection(db, colName)
        : query(collection(db, colName), where('memberUids', 'array-contains', uid));

    const makeBusinessRef = (colName: string, field: 'negocioId' | 'negocioResponsable') =>
      isExecutiveViewer
        ? collection(db, colName)
        : query(
            collection(db, colName),
            where('memberUids', 'array-contains', uid),
            where(field, '==', stationBusiness)
          );

    const makeStaffRef = () =>
      isExecutiveViewer
        ? collection(db, 'staff')
        : query(
            collection(db, 'staff'),
            where('memberUids', 'array-contains', uid),
            where('id', '==', boundStaffId)
          );

    const makeAttendanceRef = () =>
      isExecutiveViewer
        ? collection(db, 'attendance')
        : query(
            collection(db, 'attendance'),
            where('memberUids', 'array-contains', uid),
            where('staffId', '==', boundStaffId)
          );

    const makeTransactionsRef = () =>
      isExecutiveViewer
        ? collection(db, 'transactions')
        : query(
            collection(db, 'transactions'),
            where('memberUids', 'array-contains', uid),
            where('ledger', '==', 'sj_creative')
          );

    const unsubs: Array<() => void> = [];

    if (isExecutiveViewer) {
      unsubs.push(
        onSnapshot(
          collection(db, 'userProfiles'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as UserAccessProfile);
            list.sort((a, b) => a.displayName.localeCompare(b.displayName));
            setUserAccessProfiles(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'userProfiles')
        )
      );
    } else {
      unsubs.push(
        onSnapshot(
          doc(db, 'userProfiles', uid),
          (snap) => {
            const prof = snap.exists() ? (snap.data() as UserAccessProfile) : null;
            setUserAccessProfile(prof);
            setUserAccessProfiles(prof ? [prof] : []);
          },
          (err) => handleFirestoreError(err, OperationType.GET, `userProfiles/${uid}`)
        )
      );
    }

    // Core operational collections (strictly filtered by business/staff to avoid PERMISSION_DENIED)
    unsubs.push(
      onSnapshot(
        makeRef('roles'),
        (snap) => {
          if (!snap.empty) {
            setDynamicRoles(snap.docs.map((d) => d.data() as DynamicRole));
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'roles')
      ),
      onSnapshot(
        makeStaffRef(),
        (snap) => {
          if (!snap.empty) {
            const fallbackById = new Map(INITIAL_STAFF.map((s) => [s.id, s]));
            const merged = snap.docs.map((d) => {
              const raw = d.data() as StaffMember;
              const fb = fallbackById.get(raw.id);
              return {
                ...raw,
                documentId: raw.documentId || fb?.documentId,
                isMobileOperator: raw.isMobileOperator ?? fb?.isMobileOperator,
                expectedStartTime: raw.expectedStartTime || fb?.expectedStartTime || '08:00',
                avatar:
                  raw.avatar ||
                  fb?.avatar ||
                  raw.name
                    .split(' ')
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() || '')
                    .join(''),
              };
            });
            setStaffMembers(merged);
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'staff')
      ),
      onSnapshot(
        makeAttendanceRef(),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as AttendanceRecord);
          list.sort((a, b) => b.clockInIso.localeCompare(a.clockInIso));
          setAttendanceRecords(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'attendance')
      ),
      onSnapshot(
        makeBusinessRef('materials', 'negocioId'),
        (snap) => {
          setMaterials(snap.docs.map((d) => d.data() as Material));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'materials')
      ),
      onSnapshot(
        makeBusinessRef('offcuts', 'negocioId'),
        (snap) => {
          setOffcuts(snap.docs.map((d) => d.data() as Offcut));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'offcuts')
      ),
      onSnapshot(
        makeBusinessRef('orders', 'negocioResponsable'),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as WorkOrder);
          list.sort((a, b) => b.orderNumber.localeCompare(a.orderNumber));
          setWorkOrders(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
      ),
      onSnapshot(
        makeRef('catalog'),
        (snap) => {
          if (!snap.empty) {
            setCatalogProducts(snap.docs.map((d) => d.data() as CatalogProduct));
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'catalog')
      ),
      onSnapshot(
        makeRef('settings'),
        (snap) => {
          const ws = snap.docs.find((d) => d.id === 'workshop');
          if (ws) {
            setSettings(ws.data() as WorkshopSettings);
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'settings')
      )
    );

    // Commercial & cash collections: ONLY dueno, admin_tecnico, mostrador
    if (canSyncCommercial) {
      unsubs.push(
        onSnapshot(
          makeRef('clients'),
          (snap) => {
            setClients(snap.docs.map((d) => d.data() as Client));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'clients')
        ),
        onSnapshot(
          makeBusinessRef('quotes', 'negocioResponsable'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as Quote);
            list.sort((a, b) => b.folio.localeCompare(a.folio));
            setQuotes(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'quotes')
        ),
        onSnapshot(
          makeTransactionsRef(),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as FinancialTransaction);
            list.sort((a, b) => b.date.localeCompare(a.date));
            setTransactions(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
        ),
        onSnapshot(
          makeRef('blindCashCloses'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as BlindCashCloseRecord);
            list.sort((a, b) => b.closedAtIso.localeCompare(a.closedAtIso));
            setBlindCashCloses(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'blindCashCloses')
        ),
        onSnapshot(
          makeRef('approvalRequests'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ApprovalRequest);
            list.sort((a, b) => (b.requestedAtIso || '').localeCompare(a.requestedAtIso || ''));
            setApprovalRequests(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'approvalRequests')
        ),
        onSnapshot(
          makeRef('notifications'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as WorkshopNotification);
            setNotifications((prev) => {
              const map = new Map<string, WorkshopNotification>();
              prev
                .filter((n) => n.type === 'nuevo_pedido_portal' && !isMasterEmail && effectiveRole === 'mostrador')
                .forEach((n) => map.set(n.id, n));
              list.forEach((n) => map.set(n.id, n));
              const merged = Array.from(map.values());
              merged.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
              return merged;
            });
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
        ),
        onSnapshot(
          collection(db, 'vitrina'),
          (snap) => {
            if (!snap.empty) {
              setVitrinaItems(snap.docs.map((d) => d.data() as VitrinaProductItem));
            }
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'vitrina')
        )
      );

      // Non-executive mostrador stations also subscribe directly to public portal orders, clients & notifications
      if (!isExecutiveViewer && effectiveRole === 'mostrador') {
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'orders'),
              where('origen', '==', 'portal_cliente'),
              where('negocioResponsable', '==', 'sj_creative')
            ),
            (snap) => {
              const portalList = snap.docs.map((d) => d.data() as WorkOrder);
              if (portalList.length === 0) return;
              setWorkOrders((prev) => {
                const map = new Map(prev.map((o) => [o.id, o]));
                portalList.forEach((o) => map.set(o.id, o));
                const merged = Array.from(map.values());
                merged.sort((a, b) => b.orderNumber.localeCompare(a.orderNumber));
                return merged;
              });
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'orders/portal')
          ),
          onSnapshot(
            query(collection(db, 'clients'), where('ownerUid', '==', 'portal_cliente')),
            (snap) => {
              const portalClients = snap.docs.map((d) => d.data() as Client);
              if (portalClients.length === 0) return;
              setClients((prev) => {
                const map = new Map(prev.map((c) => [c.id, c]));
                portalClients.forEach((c) => map.set(c.id, c));
                const merged = Array.from(map.values());
                merged.sort((a, b) => a.name.localeCompare(b.name));
                return merged;
              });
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'clients/portal')
          ),
          onSnapshot(
            query(
              collection(db, 'notifications'),
              where('type', '==', 'nuevo_pedido_portal'),
              where('negocioId', '==', 'sj_creative')
            ),
            (snap) => {
              const portalNotifs = snap.docs.map((d) => d.data() as WorkshopNotification);
              setNotifications((prev) => {
                const map = new Map(prev.map((n) => [n.id, n]));
                portalNotifs.forEach((n) => map.set(n.id, n));
                const merged = Array.from(map.values());
                merged.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
                return merged;
              });
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'notifications/portal')
          )
        );
      }
    } else {
      setClients([]);
      setQuotes([]);
      setTransactions([]);
      setBlindCashCloses([]);
      setApprovalRequests([]);
      setNotifications([]);
    }

    // Laser parameters & scrap reports: dueno, admin_tecnico, mostrador, operador_laser
    if (canSyncLaser) {
      unsubs.push(
        onSnapshot(
          makeRef('laserParams'),
          (snap) => {
            if (!snap.empty || !isMasterEmail) {
              setLaserParams(snap.docs.map((d) => d.data() as LaserParameter));
            }
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'laserParams')
        ),
        onSnapshot(
          makeRef('scrapReports'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as LaserScrapReport);
            list.sort((a, b) => (b.reportedAtIso || '').localeCompare(a.reportedAtIso || ''));
            setScrapReports(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'scrapReports')
        )
      );
    } else {
      setLaserParams([]);
      setScrapReports([]);
    }

    // Executive-only collections: dueno & admin_tecnico
    if (canSyncExecutive) {
      unsubs.push(
        onSnapshot(
          makeRef('purchases'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as SupplierPurchase);
            list.sort((a, b) => b.date.localeCompare(a.date));
            setPurchases(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'purchases')
        ),
        onSnapshot(
          makeRef('interCompanyEntries'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as InterCompanyLedgerEntry);
            list.sort((a, b) => b.date.localeCompare(a.date));
            setInterCompanyEntries(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'interCompanyEntries')
        )
      );
    } else {
      setPurchases([]);
      setInterCompanyEntries([]);
    }

    return () => unsubs.forEach((u) => u());
  }, [firebaseUser, profileLoaded, userAccessProfile?.active, userAccessProfile?.profile, workstationProfile]);

  // Sync operational staff session with authenticated Firestore profile when not Master Email
  useEffect(() => {
    if (!firebaseUser || isMasterUser || !userAccessProfile?.active) return;
    if (userAccessProfile.staffId && staffMembers.some((s) => s.id === userAccessProfile.staffId)) {
      setCurrentStaffId(userAccessProfile.staffId);
      return;
    }
    const normalizedProfile = normalizeLegacyStationRole(userAccessProfile.profile);
    if (normalizedProfile === 'mostrador') {
      setCurrentStaffId('user-alexis');
    } else if (normalizedProfile === 'operador_laser') {
      setCurrentStaffId('user-wilfran');
    } else if (normalizedProfile === 'auxiliar_carpinteria') {
      setCurrentStaffId('user-carlos');
    } else {
      setCurrentStaffId('user-stevenson');
    }
  }, [firebaseUser, isMasterUser, userAccessProfile, staffMembers]);

  const currentUser = useMemo(() => {
    return staffMembers.find((s) => s.id === currentStaffId) || staffMembers[0] || INITIAL_STAFF[0];
  }, [staffMembers, currentStaffId]);

  const activeRole = useMemo(() => {
    return dynamicRoles.find((r) => r.id === currentUser.roleId) || dynamicRoles[0] || INITIAL_ROLES[0];
  }, [dynamicRoles, currentUser]);

  const normalizedAccessRole = userAccessProfile?.active
    ? normalizeLegacyStationRole(userAccessProfile.profile)
    : null;
  const isGerenciaProfile =
    isMasterUser ||
    workstationProfile === 'dueno' ||
    workstationProfile === 'admin_tecnico' ||
    normalizedAccessRole === 'dueno' ||
    normalizedAccessRole === 'admin_tecnico';

  const hasPermission = (perm: PermissionKey) => {
    if (isGerenciaProfile || activeRole.isMaster) return true;
    if (!isMasterUser && normalizedAccessRole) {
      if (
        normalizedAccessRole === 'auxiliar_carpinteria' &&
        (perm === 'ot.operar_laser' || perm === 'compras.unificadas' || perm === 'rrhh.roles_dinamicos' || perm === 'pedidos.ver_todos')
      ) {
        return false;
      }
      if (
        (normalizedAccessRole === 'mostrador' || normalizedAccessRole === 'operador_laser') &&
        (perm === 'ot.delegar_artesano' || perm === 'ot.operar_carpinteria' || perm === 'compras.unificadas' || perm === 'rrhh.roles_dinamicos' || perm === 'pedidos.ver_todos')
      ) {
        return false;
      }
    }
    return activeRole.permissions.includes(perm);
  };

  const canAccessBusiness = (negocio: NegocioId) => {
    if (isGerenciaProfile) return true;
    if (!isMasterUser && normalizedAccessRole) {
      if (normalizedAccessRole === 'mostrador' || normalizedAccessRole === 'operador_laser') {
        return negocio === 'sj_creative';
      }
      if (normalizedAccessRole === 'auxiliar_carpinteria') return negocio === 'el_artesano';
    }
    if (activeRole.isMaster) return true;
    return activeRole.allowedBusinesses.includes(negocio);
  };

  const switchStationUser = (staffId: string, pinAttempt?: string): { ok: boolean; error?: string } => {
    const target = staffMembers.find((s) => s.id === staffId);
    if (!target) return { ok: false, error: 'Colaborador no encontrado.' };
    if (!target.active) return { ok: false, error: 'Colaborador inactivo.' };

    // Require PIN verification when switching stations if PIN is provided or required for elevated profiles
    const targetRole = dynamicRoles.find((r) => r.id === target.roleId);
    const requiresPin = Boolean(targetRole?.isMaster || target.role === 'gerencia' || pinAttempt !== undefined);
    if (requiresPin && pinAttempt !== target.pinCode) {
      return { ok: false, error: 'PIN de acceso incorrecto.' };
    }

    setCurrentStaffId(target.id);
    localStorage.setItem('sj_active_staff_id', target.id);
    showToast(`Sesión operativa cambiada a ${target.name} (${target.roleTitle})`, 'info');
    return { ok: true };
  };

  type OwnershipScope = 'sj_creative' | 'el_artesano' | 'laser' | 'gerencia' | 'shared';

  const ownershipMetaForScope = (scope: OwnershipScope = 'shared') => {
    const uid = firebaseUser?.uid || 'local';
    const matchingUids = userAccessProfiles
      .filter((p) => {
        if (!p.active) return false;
        const norm = normalizeLegacyStationRole(p.profile);
        if (scope === 'shared') return true;
        if (scope === 'gerencia') return norm === 'dueno' || norm === 'admin_tecnico';
        if (scope === 'laser' || scope === 'sj_creative') {
          return (
            norm === 'dueno' ||
            norm === 'admin_tecnico' ||
            norm === 'mostrador' ||
            norm === 'operador_laser'
          );
        }
        return norm === 'dueno' || norm === 'admin_tecnico' || norm === 'auxiliar_carpinteria';
      })
      .map((p) => p.uid);

    const memberUids = Array.from(new Set([uid, ...matchingUids])).slice(0, 10);
    return { ownerUid: uid, memberUids };
  };

  const ownershipMeta = () => ownershipMetaForScope('shared');

  const preserveOwnership = (existingDoc?: { ownerUid?: string; memberUids?: string[] }) => {
    const uid = firebaseUser?.uid || 'local';
    const ownerUid = existingDoc?.ownerUid || uid;
    const members =
      existingDoc?.memberUids && existingDoc.memberUids.length > 0
        ? existingDoc.memberUids.slice(0, 10)
        : [ownerUid];
    return { ownerUid, memberUids: members };
  };

  const signIn = async () => {
    setAuthError(null);
    try {
      await loginWithGoogle();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudo conectar con la cuenta Google del taller.';
      setAuthError(message);
    }
  };

  const signOut = async () => {
    setAuthError(null);
    await logoutGoogle();
  };

  const saveVitrinaItem = async (item: VitrinaProductItem) => {
    const withOwnership: VitrinaProductItem = {
      ...item,
      ...preserveOwnership(item),
    };
    setVitrinaItems((prev) => {
      const exists = prev.some((it) => it.id === item.id);
      const next = exists
        ? prev.map((it) => (it.id === item.id ? withOwnership : it))
        : [withOwnership, ...prev];
      persistCollection('vitrinaItems', next);
      try {
        localStorage.setItem('sj_vitrina_stock_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
    if (firebaseUser) {
      try {
        await setDoc(
          doc(db, 'vitrina', withOwnership.id),
          stripUndefined({ ...withOwnership, ...ownershipMetaForScope('sj_creative') })
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `vitrina/${withOwnership.id}`);
      }
    }
  };

  const deleteVitrinaItem = async (itemId: string) => {
    if (!['dueno', 'admin_tecnico'].includes(workstationProfile)) {
      showToast('Solo Gerencia o Administración puede eliminar artículos de vitrina.', 'warning');
      return;
    }
    setVitrinaItems((prev) => {
      const next = prev.filter((it) => it.id !== itemId);
      persistCollection('vitrinaItems', next);
      try {
        localStorage.setItem('sj_vitrina_stock_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
    if (firebaseUser) {
      try {
        await deleteDoc(doc(db, 'vitrina', itemId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `vitrina/${itemId}`);
      }
    }
  };

  const seedDefaultVitrinaCatalog = async () => {
    const existingIds = new Set(vitrinaItems.map((it) => it.id));
    const toAdd = PRODUCTOS_VITRINA_INICIALES.filter((it) => !existingIds.has(it.id)).map((it) => ({
      ...it,
      ...ownershipMetaForScope('sj_creative'),
    }));
    const merged = [...vitrinaItems, ...toAdd];
    setVitrinaItems(merged);
    persistCollection('vitrinaItems', merged);
    try {
      localStorage.setItem('sj_vitrina_stock_v1', JSON.stringify(merged));
    } catch {}
    if (firebaseUser) {
      try {
        const batch = writeBatch(db);
        merged.forEach((item) => {
          batch.set(
            doc(db, 'vitrina', item.id),
            stripUndefined({ ...item, ...ownershipMetaForScope('sj_creative') })
          );
        });
        await batch.commit();
        showToast(`Catálogo de 3 tipos sincronizado (${merged.length} productos en vitrina y /portal).`, 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'vitrina/seed');
      }
    } else {
      showToast(`Catálogo base cargado (${merged.length} productos disponibles).`, 'success');
    }
  };

  // Actions (con guardas RBAC centralizadas)
  const updateSettings = async (newSettings: Partial<WorkshopSettings>) => {
    if (!['dueno', 'admin_tecnico'].includes(workstationProfile)) {
      showToast('Solo Gerencia o Admin Técnico puede modificar la configuración maestra.', 'warning');
      return;
    }
    const updated = { ...settings, ...newSettings, ...preserveOwnership(settings) };
    setSettings(updated);
    persistCollection('settings', updated);
    const nextPublicConfig = buildPublicStorefrontConfig(updated, firebaseUser?.uid);
    setPublicStorefrontConfig(nextPublicConfig);
    if (!firebaseUser) {
      showToast('Configuración guardada.', 'success');
      return;
    }
    try {
      await setDoc(doc(db, 'settings', 'workshop'), stripUndefined(updated));
      await setDoc(doc(db, 'publicStorefront', 'config'), stripUndefined(nextPublicConfig)).catch(
        (err) => handleFirestoreError(err, OperationType.WRITE, 'publicStorefront/config')
      );
      showToast('Configuración guardada y tarifas del Portal Público actualizadas.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/workshop');
    }
  };

  const submitPublicPortalOrder = async (
    payload: PortalOrderSubmissionPayload
  ): Promise<{ order: WorkOrder; suggestedDeposit: number; whatsappUrl: string }> => {
    const cleanName = payload.clientName.trim() || 'Cliente Portal';
    const cleanPhone = payload.clientPhone.trim();
    const rawItemsSum = payload.items.reduce((sum, it) => sum + it.subtotal, 0);
    const totalAmount = Math.max(
      1000,
      Math.round(
        typeof payload.consolidatedTotalAmount === 'number' &&
          Number.isFinite(payload.consolidatedTotalAmount) &&
          payload.consolidatedTotalAmount >= 1000
          ? payload.consolidatedTotalAmount
          : rawItemsSum
      )
    );
    const totalQty = Math.max(
      1,
      payload.items.reduce((sum, it) => sum + Math.max(1, it.quantity), 0)
    );

    const customItemsInOrder = payload.items.filter((i) => i.productType === 'personalizado');
    if (customItemsInOrder.length > 0) {
      const customVarSum = customItemsInOrder.reduce(
        (sum, it) => sum + (it.variableSubtotal ?? it.subtotal),
        0
      );
      const customTotal = roundUp500COP(customVarSum + publicStorefrontConfig.publicSetupFee);
      if (customTotal < CUSTOM_ORDER_MIN_THRESHOLD_COP) {
        throw new Error(buildLowCustomQuoteAlertMessage(customTotal));
      }
    }

    const hasCustom = customItemsInOrder.length > 0;
    const hasStandard = payload.items.some((i) => i.productType === 'estandar_laser');
    const leadDays = hasCustom ? 4 : hasStandard ? 2 : 0;
    const promiseDate = getColombiaDateOffsetIso(leadDays);
    const nowIso = new Date().toISOString();

    // Unique timestamp-based folio independent of local workOrders.length (works unauthenticated on /portal)
    const uniqueSuffix = `${Date.now().toString().slice(-6)}`;
    const orderNumber = `PORTAL-${uniqueSuffix}`;
    const folio = `PORTAL-${uniqueSuffix}`;
    const orderId = `ord-portal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // Gather up to 3 compressed Base64 reference photos from custom items
    const referencePhotos: ReferencePhoto[] = [];
    for (const item of payload.items) {
      if (item.referencePhoto && referencePhotos.length < 3) {
        referencePhotos.push(item.referencePhoto);
      }
    }

    const firstCustom = payload.items.find((i) => i.productType === 'personalizado');
    const titleSummary =
      payload.items.length === 1
        ? payload.items[0].nombre
        : `${payload.items[0].nombre} (+${payload.items.length - 1} más)`;

    const deliveryLabels: Record<PortalOrderSubmissionPayload['deliveryMode'], string> = {
      recoger_taller: 'Recoger en taller Cisneros',
      domicilio_cisneros: 'Domicilio en Cisneros',
      envio_nacional: 'Envío nacional',
    };

    const lineDetails = payload.items
      .map((it, idx) => {
        const typeTag =
          it.productType === 'exhibicion'
            ? 'Vitrina'
            : it.productType === 'estandar_laser'
            ? 'Estándar/Mayorista'
            : 'Personalizado';
        const customInfo =
          it.productType === 'personalizado'
            ? ` [${it.materialLabel || it.categoria}${
                it.widthCm && it.heightCm ? ` · ${it.widthCm}×${it.heightCm} cm` : ''
              }${it.especificaciones ? ` · ${it.especificaciones}` : ''}]`
            : '';
        return `${idx + 1}. (${typeTag}) ${it.nombre} ×${it.quantity} — $${it.subtotal.toLocaleString('es-CO')} COP (${it.tiempoEntrega})${customInfo}`;
      })
      .join('\n');

    const materialSpecs = firstCustom
      ? `${firstCustom.materialLabel || firstCustom.categoria}${
          firstCustom.widthCm && firstCustom.heightCm
            ? ` (${firstCustom.widthCm}×${firstCustom.heightCm} cm)`
            : ''
        }`
      : Array.from(new Set(payload.items.map((i) => i.categoria))).join(' / ');

    // Client upsert (portal_cliente ownership so staff can read/update)
    const portalOwnership = { ownerUid: 'portal_cliente', memberUids: ['portal_cliente'] };
    const normalizedPhone = cleanPhone.replace(/\D/g, '');
    const matchedClient = clients.find(
      (c) =>
        (normalizedPhone.length >= 7 && c.phone.replace(/\D/g, '') === normalizedPhone) ||
        normalizeNameInput(c.name) === normalizeNameInput(cleanName)
    );
    const clientId = matchedClient?.id || `cli-portal-${Date.now()}`;

    const newClientDoc: Client = {
      id: clientId,
      name: cleanName,
      phone: cleanPhone,
      email: '',
      notes: `Pedido autónomo desde /portal (${deliveryLabels[payload.deliveryMode]})`,
      ordersCount: 1,
      totalSpent: 0,
      createdAt: getColombiaDateIso(),
      ...portalOwnership,
    };

    // Track exact vitrina units reserved so cancellation/rejection restores stock automatically
    const vitrinaReservedMap = new Map<string, number>();
    for (const ci of payload.items) {
      if (ci.productType === 'exhibicion' && ci.productId && ci.quantity > 0) {
        vitrinaReservedMap.set(ci.productId, (vitrinaReservedMap.get(ci.productId) || 0) + ci.quantity);
      }
    }
    const vitrinaReservedItems = Array.from(vitrinaReservedMap.entries()).map(
      ([productId, quantity]) => ({ productId, quantity })
    );

    const newOrder: WorkOrder = stripUndefined({
      id: orderId,
      orderNumber,
      folio,
      origen: 'portal_cliente',
      negocioResponsable: 'sj_creative',
      clientId,
      clientName: cleanName,
      clientPhone: cleanPhone,
      title: `[Portal] ${titleSummary}`.slice(0, 195),
      detailSpecs: lineDetails.slice(0, 980),
      description: `PEDIDO AUTÓNOMO DESDE /portal · Entrega: ${deliveryLabels[payload.deliveryMode]}${
        payload.deliveryAddress ? ` (${payload.deliveryAddress.trim()})` : ''
      }${payload.customerNotes ? ` · Nota cliente: ${payload.customerNotes.trim()}` : ''}\n${lineDetails}`.slice(0, 1400),
      machineId: 'ruijie-1390',
      machineName: 'Láser Ruijie 1390 (130×90 cm)',
      materialSpecs: materialSpecs.slice(0, 180),
      quantity: totalQty,
      priority: hasCustom ? 'alta' : 'normal',
      status: 'pendiente_validacion_abono',
      alertLabel: 'VALIDAR ABONO',
      totalAmount,
      depositPaid: 0,
      balanceDue: totalAmount,
      promiseDate,
      promiseTime: '17:00',
      createdAt: getColombiaDateIso(),
      operatorNotes: firstCustom?.especificaciones || '',
      referencePhotos: referencePhotos.length > 0 ? referencePhotos : undefined,
      vitrinaReservedItems: vitrinaReservedItems.length > 0 ? vitrinaReservedItems : undefined,
      vitrinaStockRestored: false,
      paymentRecords: [],
      laserDetails: firstCustom
        ? {
            dxfFileReady: false,
            powerPercent: 65,
            speedMmS: 18,
            passes: 1,
            tubeMinutesLogged: 0,
            sheetsUsed: 0,
            scrapWastePercent: 15,
            cuttingCompleted: false,
            airPressureBar: 2,
            widthCm: firstCustom.widthCm,
            heightCm: firstCustom.heightCm,
            materialKey: firstCustom.materialKey,
          }
        : undefined,
      technicalChecklist: {
        dxfChecked: !hasCustom,
        materialReserved: payload.items.every((i) => i.productType === 'exhibicion'),
        machineSetup: false,
        cutDone: false,
        finishCleaned: false,
        packagingDone: false,
        clientNotified: false,
        paidInFull: false,
      },
      auditTrail: [
        {
          timestampIso: nowIso,
          userName: 'Portal Público (/portal)',
          field: 'Creación Autónoma',
          oldValue: 'Carrito cliente',
          newValue: `${orderNumber} · Pendiente validación de abono 50% ($${Math.round(totalAmount * 0.5).toLocaleString('es-CO')})`,
        },
      ],
      thumbnailType: 'laser',
      thumbnailText: hasCustom ? 'A MEDIDA' : hasStandard ? 'MAYORISTA' : 'VITRINA',
      ...portalOwnership,
    });

    // Shield against 1 MiB Firestore document size limit before sending
    const payloadSizeCheck = assertFirestorePayloadUnderLimit(newOrder, 'tu pedido');
    if (!payloadSizeCheck.ok) {
      throw new Error(payloadSizeCheck.message);
    }

    const portalNotif: WorkshopNotification = {
      id: `notif-portal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type: 'nuevo_pedido_portal',
      negocioId: 'sj_creative',
      orderId,
      orderNumber,
      orderTitle: newOrder.title,
      clientName: cleanName,
      triggeredByWorkerId: 'portal_cliente',
      triggeredByWorkerName: 'Portal Público',
      message: `Nuevo pedido ${orderNumber} desde /portal por $${totalAmount.toLocaleString('es-CO')} COP (${cleanName}). Validar abono 50% para pasar a cola.`,
      createdAtIso: nowIso,
      read: false,
      ...portalOwnership,
    };

    // 1. Compute vitrina stock decrements synchronously OUTSIDE setState (React 19 safe)
    const exhibicionDecrements: Array<{ id: string; nextStock: number }> = [];
    const nextVitrinaItems = vitrinaItems.map((v) => {
      const matchingQty = payload.items
        .filter((ci) => ci.productId === v.id && ci.productType === 'exhibicion')
        .reduce((sum, ci) => sum + ci.quantity, 0);
      if (matchingQty <= 0) return v;
      const nextStock = Math.max(0, v.stockExhibido - matchingQty);
      exhibicionDecrements.push({ id: v.id, nextStock });
      return { ...v, stockExhibido: nextStock };
    });

    // 2. Persist primary order to Firestore FIRST; throw real error on failure (never false confirmation)
    try {
      await setDoc(doc(db, 'orders', orderId), stripUndefined(newOrder));
    } catch (err) {
      console.error('Error crítico guardando pedido de /portal en Firestore:', err);
      throw new Error(
        'No se pudo enviar tu pedido al servidor del taller (error de conexión o permisos). Verifica tu internet e intenta nuevamente.'
      );
    }

    // 3. Persist auxiliary documents in Firestore (client, notification, vitrina stock decrements)
    if (!matchedClient) {
      try {
        await setDoc(doc(db, 'clients', clientId), stripUndefined(newClientDoc));
      } catch (err) {
        console.error('Error registrando cliente de /portal en Firestore:', err);
      }
    }
    try {
      await setDoc(doc(db, 'notifications', portalNotif.id), stripUndefined(portalNotif));
    } catch (err) {
      console.error('Error enviando notificación de /portal en Firestore:', err);
    }
    for (const dec of exhibicionDecrements) {
      try {
        await updateDoc(doc(db, 'vitrina', dec.id), { stockExhibido: dec.nextStock });
      } catch (err) {
        console.error(`Error descontando stock de vitrina (${dec.id}) en Firestore:`, err);
      }
    }

    // 4. Commit local state only after Firestore accepted the order
    if (!matchedClient) {
      const nextClients = [newClientDoc, ...clients];
      setClients(nextClients);
      persistCollection('clients', nextClients);
    }

    const nextOrders = [newOrder, ...workOrders];
    setWorkOrders(nextOrders);
    persistCollection('workOrders', nextOrders);

    const nextNotifs = [portalNotif, ...notifications];
    setNotifications(nextNotifs);
    persistCollection('notifications', nextNotifs);

    if (exhibicionDecrements.length > 0) {
      setVitrinaItems(nextVitrinaItems);
      persistCollection('vitrinaItems', nextVitrinaItems);
      try {
        localStorage.setItem('sj_vitrina_stock_v1', JSON.stringify(nextVitrinaItems));
      } catch {}
    }

    const suggestedDeposit = Math.round(totalAmount * 0.5);
    const waDigits = (publicStorefrontConfig.whatsappNumber || settings.whatsappNumber || '573000000000').replace(/\D/g, '');
    const waMsg = [
      `Hola SJ Creative, acabo de registrar el pedido *${orderNumber}* desde el Portal Web.`,
      `Cliente: ${cleanName}`,
      `Total: $${totalAmount.toLocaleString('es-CO')} COP`,
      `Abono 50% para iniciar: $${suggestedDeposit.toLocaleString('es-CO')} COP`,
      `Entrega: ${deliveryLabels[payload.deliveryMode]}`,
      `Detalle:`,
      lineDetails,
      `Adjunto comprobante de transferencia / Nequi para aprobar mi pedido.`,
    ].join('\n');
    const whatsappUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(waMsg)}`;

    return { order: newOrder, suggestedDeposit, whatsappUrl };
  };

  /**
   * Idempotently restores reserved Vitrina/Exhibición stock when an unfulfilled order
   * (e.g. /portal order rejected for lack of deposit or cancelled) is cancelled or deleted.
   */
  const restoreVitrinaStockForOrder = async (order: WorkOrder): Promise<number> => {
    if (order.vitrinaStockRestored || order.status === 'entregado') return 0;
    const reserved = order.vitrinaReservedItems;
    if (!reserved || reserved.length === 0) return 0;

    const qtyByProduct = new Map<string, number>();
    for (const item of reserved) {
      const q = Math.max(0, Math.round(Number(item.quantity) || 0));
      if (q > 0 && item.productId) {
        qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + q);
      }
    }
    if (qtyByProduct.size === 0) return 0;

    const updates: Array<{ id: string; nextStock: number; added: number }> = [];
    const nextVitrina = vitrinaItems.map((v) => {
      const addQty = qtyByProduct.get(v.id) || 0;
      if (addQty <= 0) return v;
      const nextStock = Math.max(0, (v.stockExhibido || 0) + addQty);
      updates.push({ id: v.id, nextStock, added: addQty });
      return { ...v, stockExhibido: nextStock };
    });

    if (updates.length === 0) return 0;

    setVitrinaItems(nextVitrina);
    persistCollection('vitrinaItems', nextVitrina);
    try {
      localStorage.setItem('sj_vitrina_stock_v1', JSON.stringify(nextVitrina));
    } catch {}

    if (firebaseUser) {
      for (const upd of updates) {
        try {
          await updateDoc(doc(db, 'vitrina', upd.id), { stockExhibido: upd.nextStock });
        } catch (err) {
          console.error(`Error restaurando stock de vitrina (${upd.id}) en Firestore:`, err);
        }
      }
    }

    return updates.reduce((sum, u) => sum + u.added, 0);
  };

  const approvePortalOrderForCutting = async (
    orderId: string,
    payment?: {
      amount: number;
      method: PaymentMethod;
      referenceCode?: string;
      receiptUrl?: string;
      receiptName?: string;
    }
  ) => {
    if (!['dueno', 'admin_tecnico', 'mostrador'].includes(workstationProfile)) {
      showToast('Solo Mostrador o Gerencia puede validar abonos y aprobar pedidos del portal.', 'warning');
      return;
    }
    const existing = workOrders.find((w) => w.id === orderId);
    if (!existing) return;

    const nowIso = new Date().toISOString();
    const approverName = quickSession?.displayName || currentUser.name;
    const validAdd =
      payment && Number.isFinite(payment.amount) && payment.amount > 0
        ? Math.min(existing.balanceDue, Math.round(payment.amount))
        : 0;
    const nextDeposit = existing.depositPaid + validAdd;
    const nextBalance = Math.max(0, existing.totalAmount - nextDeposit);

    const paymentRecords = [...(existing.paymentRecords || [])];
    if (validAdd > 0 && payment) {
      paymentRecords.push(
        stripUndefined({
          id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          amount: validAdd,
          method: payment.method,
          dateIso: nowIso,
          registeredBy: approverName,
          referenceCode: payment.referenceCode?.trim() || undefined,
          note: 'Abono validado al aprobar pedido del Portal Público',
          receiptUrl: payment.receiptUrl || undefined,
          receiptName: payment.receiptName || undefined,
        })
      );
    }

    const audit: AuditEntry = {
      timestampIso: nowIso,
      userName: approverName,
      field: 'Validación Abono / Aprobación Corte',
      oldValue: existing.status,
      newValue: `en_cola${validAdd > 0 ? ` · Abono +$${validAdd.toLocaleString('es-CO')}` : ' · Aprobado sin cobro adicional'}`,
    };

    const updated: WorkOrder = {
      ...existing,
      status: 'en_cola',
      alertLabel: computeAlertLabel(existing.promiseDate, 'en_cola'),
      depositPaid: nextDeposit,
      balanceDue: nextBalance,
      paymentRecords: paymentRecords.slice(-20),
      auditTrail: [...(existing.auditTrail || []), audit].slice(-40),
      technicalChecklist: {
        ...existing.technicalChecklist,
        dxfChecked: true,
        paidInFull: existing.totalAmount > 0 && nextBalance === 0,
      },
      ...preserveOwnership(existing),
    };

    const nextOrders = workOrders.map((w) => (w.id === orderId ? updated : w));
    setWorkOrders(nextOrders);
    persistCollection('workOrders', nextOrders);

    let paymentTx: FinancialTransaction | null = null;
    if (validAdd > 0 && payment) {
      paymentTx = {
        id: `tx-${Date.now()}`,
        date: getColombiaDateIso(),
        type: 'ingreso_venta',
        ledger: 'sj_creative',
        category: 'Abono Portal Público',
        amount: validAdd,
        paymentMethod: payment.method,
        description: `Abono validado ${existing.orderNumber} · ${existing.clientName}${
          payment.referenceCode ? ` (Ref: ${payment.referenceCode.trim()})` : ''
        }`,
        orderId: existing.id,
        registeredBy: approverName,
        ...ownershipMetaForScope('sj_creative'),
      };
      const nextTxs = [paymentTx, ...transactions];
      setTransactions(nextTxs);
      persistCollection('transactions', nextTxs);
    }

    // Mark related unread portal notifications as read
    const relatedNotifs = notifications.filter((n) => n.orderId === orderId && !n.read);
    if (relatedNotifs.length > 0) {
      setNotifications((prev) =>
        prev.map((n) => (n.orderId === orderId ? { ...n, read: true } : n))
      );
    }

    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'orders', orderId), stripUndefined(updated));
        if (paymentTx) {
          await setDoc(doc(db, 'transactions', paymentTx.id), stripUndefined(paymentTx));
        }
        for (const rn of relatedNotifs) {
          await setDoc(doc(db, 'notifications', rn.id), stripUndefined({ ...rn, read: true })).catch(() => {});
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    }

    showToast(
      `${existing.orderNumber} aprobado y enviado directo a la Cola Láser (Ruijie 1390).`,
      'success'
    );
  };

  const updateStationPin = async (
    role: StationRoleId,
    newPin: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (workstationProfile !== 'admin_tecnico') {
      return { ok: false, error: 'Solo Admin Técnico puede cambiar PINs de usuarios.' };
    }
    const clean = newPin.replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) {
      return { ok: false, error: 'El PIN debe tener exactamente 4 dígitos.' };
    }
    let salt = '';
    let hash = '';
    try {
      salt = generatePinSalt(role);
      hash = await hashStationPin(role, clean, salt);
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Web Crypto API no disponible en este contexto.',
      };
    }
    const updatedAt = new Date().toISOString();
    const nextHashes: StationPinHashMap = {
      ...stationPinHashes,
      [role]: { salt, hash, updatedAt },
    };
    setStationPinHashes(nextHashes);
    saveStationPinHashes(nextHashes);
    clearPinLockout(role);

    // Sincronizar hashes (nunca PINs en claro) en settings + Firestore + Express
    const nextSettings: WorkshopSettings = {
      ...settings,
      stationPinHashes: nextHashes,
      ...preserveOwnership(settings),
    };
    setSettings(nextSettings);
    persistCollection('settings', nextSettings);

    if (backendAvailableRef.current && serverAuthTokenRef.current) {
      fetch('/api/auth/station-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getServerAuthHeaders() },
        body: JSON.stringify({ role, salt, hash, updatedAt }),
      }).catch(() => {});
    }

    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'settings', 'workshop'), stripUndefined(nextSettings));
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'settings/workshop');
      }
    }

    showToast(`PIN de ${getRoleMeta(role).shortLabel} actualizado (SHA-256).`, 'success');
    return { ok: true };
  };

  const switchWorkstationProfile = async (
    target: WorkstationProfile,
    pinAttempt?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const normalizedTarget = normalizeLegacyStationRole(target);
    const meta = getRoleMeta(normalizedTarget);

    const lockStatus = getPinLockoutStatus(normalizedTarget);
    if (lockStatus.locked) {
      return {
        ok: false,
        error: `Estación ${meta.shortLabel} bloqueada temporalmente. Espera ${formatLockoutMinutes(lockStatus.remainingMs)}.`,
      };
    }

    const cleanPin = (pinAttempt || '').replace(/\D/g, '');
    if (cleanPin.length !== 4) {
      return {
        ok: false,
        error: `Ingresa el PIN de 4 dígitos para ${meta.shortLabel}.`,
      };
    }

    const hashRecord = stationPinHashes[normalizedTarget];
    let valid = false;
    try {
      valid = await verifyStationPinHash(normalizedTarget, cleanPin, hashRecord);
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Web Crypto API no disponible en este contexto.',
      };
    }
    if (!valid) {
      const failRes = recordFailedPinAttempt(normalizedTarget);
      if (failRes.locked) {
        return {
          ok: false,
          error: `Demasiados intentos fallidos. ${meta.shortLabel} bloqueado durante 5 minutos.`,
        };
      }
      return {
        ok: false,
        error: `PIN incorrecto para ${meta.shortLabel}. Intentos restantes: ${failRes.remainingAttempts}.`,
      };
    }

    const srv = await exchangeServerSessionToken(normalizedTarget, cleanPin);
    if (srv.token) {
      serverAuthTokenRef.current = srv.token;
      backendAvailableRef.current = true;
    }

    clearPinLockout(normalizedTarget);
    setWorkstationProfile(normalizedTarget);
    setCurrentStaffId(meta.staffId);
    setQuickSession((prev) =>
      prev
        ? {
            ...prev,
            staffId: meta.staffId,
            displayName: meta.testDisplayName,
            isOwner: normalizedTarget === 'dueno' || normalizedTarget === 'admin_tecnico',
            stationRole: normalizedTarget,
          }
        : prev
    );
    showToast(`Usuario activo: ${meta.label}`, 'info');
    return { ok: true };
  };

  const persistApprovalRequests = (next: ApprovalRequest[]) => {
    mutatedKeysRef.current.add('approvalRequests');
    setApprovalRequests(next);
    void idbSet('approvalRequests', next);
    try {
      localStorage.setItem('sj_approval_requests_v1', JSON.stringify(next));
    } catch {}
    persistCollection('approvalRequests', next);
  };

  const createApprovalRequest = (
    req: Omit<ApprovalRequest, 'id' | 'status' | 'requestedBy' | 'requestedRole' | 'requestedAtIso'>
  ): ApprovalRequest => {
    const created: ApprovalRequest = {
      ...req,
      id: `apr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      status: 'pendiente',
      requestedBy: quickSession?.displayName || currentUser.name,
      requestedRole: workstationProfile,
      requestedAtIso: new Date().toISOString(),
      ...ownershipMetaForScope('shared'),
    };
    persistApprovalRequests([created, ...approvalRequests]);
    if (firebaseUser) {
      void setDoc(doc(db, 'approvalRequests', created.id), stripUndefined(created)).catch((err) =>
        handleFirestoreError(err, OperationType.CREATE, `approvalRequests/${created.id}`)
      );
    }
    showToast('Solicitud enviada a la Bandeja de Aprobaciones del Dueño.', 'info');
    return created;
  };

  const resolveApprovalRequest = (
    id: string,
    decision: 'aprobada' | 'rechazada',
    note?: string
  ) => {
    if (workstationProfile !== 'dueno' && workstationProfile !== 'admin_tecnico') {
      showToast('Solo Gerencia o Admin Técnico pueden resolver solicitudes de aprobación.', 'warning');
      return;
    }
    const nowIso = new Date().toISOString();
    const resolver = quickSession?.displayName || currentUser.name;
    let updatedItem: ApprovalRequest | null = null;
    const next = approvalRequests.map((item) => {
      if (item.id === id) {
        updatedItem = {
          ...item,
          status: decision,
          resolvedBy: resolver,
          resolvedAtIso: nowIso,
          resolutionNote: note?.trim() || undefined,
          ...preserveOwnership(item),
        };
        return updatedItem;
      }
      return item;
    });
    persistApprovalRequests(next);
    if (firebaseUser && updatedItem) {
      void setDoc(doc(db, 'approvalRequests', id), stripUndefined(updatedItem)).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `approvalRequests/${id}`)
      );
    }
    showToast(
      decision === 'aprobada'
        ? 'Solicitud APROBADA con registro en bitácora.'
        : 'Solicitud RECHAZADA.',
      decision === 'aprobada' ? 'success' : 'warning'
    );
  };

  const recordManagementWithdrawal = async (payload: {
    amount: number;
    reason: string;
    paymentMethod?: PaymentMethod;
  }) => {
    if (workstationProfile !== 'dueno' && workstationProfile !== 'admin_tecnico') {
      showToast('Solo el Dueño o Admin Técnico pueden registrar Retiros de Gerencia.', 'warning');
      return;
    }
    if (!Number.isFinite(payload.amount) || payload.amount <= 0 || !payload.reason.trim()) return;
    const now = new Date();
    const timeStr = getColombiaTimeHHMM(now);
    const who = quickSession?.displayName || currentUser.name;
    await addTransaction({
      date: getColombiaDateIso(now),
      registeredAtTime: timeStr,
      type: 'retiro_gerencia',
      ledger: 'sj_creative',
      category: 'Retiro de Gerencia (Auditado)',
      amount: Math.round(payload.amount),
      paymentMethod: payload.paymentMethod || 'efectivo',
      description: `Retiro de Gerencia [${timeStr}] · ${who}: ${payload.reason.trim()}`,
    });
    showToast(
      `Retiro de Gerencia por $${Math.round(payload.amount).toLocaleString('es-CO')} registrado a las ${timeStr}.`,
      'warning'
    );
  };

  const sendInternalLaserOrderFromArtesano = async (payload: {
    title: string;
    materialSpecs: string;
    description: string;
    quantity: number;
    promiseDate: string;
    areaCm2?: number;
    estimatedMinutes?: number;
  }): Promise<WorkOrder> => {
    const qty = Math.max(1, payload.quantity || 1);
    const matNorm = (payload.materialSpecs || '').toLowerCase();
    const matchedMat =
      materials.find(
        (m) =>
          m.negocioId === 'sj_creative' &&
          (matNorm.includes(m.name.toLowerCase().slice(0, 8)) ||
            (matNorm.includes('dorado') && m.name.toLowerCase().includes('dorado')) ||
            ((matNorm.includes('acrílico') || matNorm.includes('acrilico')) &&
              (m.name.toLowerCase().includes('acrílico') || m.name.toLowerCase().includes('acrilico'))) ||
            (matNorm.includes('mdf') && m.name.toLowerCase().includes('mdf')))
      ) || materials.find((m) => m.negocioId === 'sj_creative');

    // Tarifa Interna de Transferencia: guardada en campo privado (jamás en order.description)
    const areaCm2 = Math.max(100, payload.areaCm2 || 400 * qty);
    const sheetCm2 =
      matchedMat && matchedMat.sheetWidthMm > 0 && matchedMat.sheetHeightMm > 0
        ? (matchedMat.sheetWidthMm / 10) * (matchedMat.sheetHeightMm / 10)
        : 21000;
    const sheetUnitCost = matchedMat?.unitCost || 120000;
    const materialCost = Math.round((areaCm2 / sheetCm2) * sheetUnitCost);
    const estMinutes = Math.max(3, payload.estimatedMinutes || Math.round(4 * qty));
    const machineWearCost = Math.round(estMinutes * 350);
    const minMarginPct = Math.max(0, settings.interCompanyMinMarginPct ?? 15);
    const baseInternalCost = materialCost + machineWearCost;
    const minMarginCost = Math.round((baseInternalCost * minMarginPct) / 100);
    const totalTransferRate = Math.max(3500, baseInternalCost + minMarginCost);

    const order = await createDirectOrder({
      negocioResponsable: 'sj_creative',
      clientName: 'Taller El Artesano (Orden Interna)',
      clientPhone: settings.phone || '+57',
      title: `[Interno Artesano] ${payload.title.trim()}`,
      materialSpecs: payload.materialSpecs.trim() || 'MDF 3mm / Acrílico Dorado',
      description: `Solicitud interna desde Taller El Artesano por ${quickSession?.displayName || currentUser.name}. ${payload.description.trim()}`.trim(),
      quantity: qty,
      totalAmount: 0,
      depositPaid: 0,
      promiseDate: payload.promiseDate,
      promiseTime: '17:00',
      priority: 'alta',
    });

    setWorkOrders((prev) => {
      const next = prev.map((o) =>
        o.id === order.id
          ? {
              ...o,
              origen: 'interno_artesano' as const,
              internalTransferRateCop: totalTransferRate,
            }
          : o
      );
      persistCollection('workOrders', next);
      return next;
    });

    const icEntry: InterCompanyLedgerEntry = {
      id: `ic-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      date: getColombiaDateIso(),
      orderId: order.id,
      orderNumber: order.orderNumber,
      title: payload.title.trim(),
      materialSpecs: payload.materialSpecs.trim() || 'Acrílico / MDF',
      quantity: qty,
      fromBusiness: 'el_artesano',
      toBusiness: 'sj_creative',
      materialCost,
      machineWearCost,
      minMarginPct,
      minMarginCost,
      totalTransferRate,
      status: 'pendiente',
      createdBy: quickSession?.displayName || currentUser.name,
      ...ownershipMetaForScope('gerencia'),
    };

    setInterCompanyEntries((prev) => {
      const next = [icEntry, ...prev];
      mutatedKeysRef.current.add('interCompanyEntries');
      void idbSet('interCompanyEntries', next);
      try {
        localStorage.setItem('sj_intercompany_ledger_v1', JSON.stringify(next));
      } catch {}
      persistCollection('interCompanyEntries', next);
      return next;
    });

    if (firebaseUser) {
      void setDoc(doc(db, 'interCompanyEntries', icEntry.id), stripUndefined(icEntry)).catch((err) =>
        handleFirestoreError(err, OperationType.CREATE, `interCompanyEntries/${icEntry.id}`)
      );
    }

    showToast(
      `Orden interna enviada a Ruijie 1390 · Cruce Inter-Empresas registrado (sin afectar caja diaria).`,
      'success'
    );
    return order;
  };

  const reconcileInterCompanyEntry = (id: string) => {
    if (workstationProfile !== 'dueno' && workstationProfile !== 'admin_tecnico') {
      showToast('Solo Gerencia o Admin Técnico pueden conciliar Cruces Inter-Empresas.', 'warning');
      return;
    }
    const targetEntry = interCompanyEntries.find((entry) => entry.id === id);
    if (!targetEntry) return;

    const nowIso = new Date().toISOString();
    const updatedEntry: InterCompanyLedgerEntry = {
      ...targetEntry,
      status: 'conciliado',
      reconciledAtIso: nowIso,
      ...preserveOwnership(targetEntry),
    };
    const nextEntries = interCompanyEntries.map((entry) =>
      entry.id === id ? updatedEntry : entry
    );

    mutatedKeysRef.current.add('interCompanyEntries');
    setInterCompanyEntries(nextEntries);
    void idbSet('interCompanyEntries', nextEntries);
    try {
      localStorage.setItem('sj_intercompany_ledger_v1', JSON.stringify(nextEntries));
    } catch {}
    persistCollection('interCompanyEntries', nextEntries);

    if (firebaseUser) {
      void setDoc(doc(db, 'interCompanyEntries', id), stripUndefined(updatedEntry)).catch((err) =>
        handleFirestoreError(err, OperationType.UPDATE, `interCompanyEntries/${id}`)
      );
    }
    showToast('Movimiento de Cruce Inter-Empresas marcado como conciliado.', 'success');
  };

  const submitBlindCashClose = (payload: {
    countedCash: number;
    countedTransfers: number;
    notes?: string;
  }): BlindCashCloseRecord => {
    const today = getColombiaDateIso();
    const todaySj = transactions.filter(
      (t) => t.ledger === 'sj_creative' && t.date === today
    );

    let expectedCash = 0;
    let expectedTransfers = 0;
    for (const tx of todaySj) {
      const isIncome = tx.type === 'ingreso_venta';
      const isOutflow =
        tx.type === 'retiro_gerencia' ||
        tx.type === 'gasto_operativo' ||
        tx.type === 'compra_proveedor' ||
        tx.type === 'pago_nomina';
      const signed = isIncome ? tx.amount : isOutflow ? -tx.amount : 0;
      if (tx.paymentMethod === 'efectivo') {
        expectedCash += signed;
      } else if (
        tx.paymentMethod === 'transferencia' ||
        tx.paymentMethod === 'nequi_daviplata' ||
        tx.paymentMethod === 'consignacion'
      ) {
        expectedTransfers += signed;
      }
    }

    const countedCash = Math.max(0, Math.round(payload.countedCash || 0));
    const countedTransfers = Math.max(0, Math.round(payload.countedTransfers || 0));
    const cashDiff = countedCash - expectedCash;
    const transferDiff = countedTransfers - expectedTransfers;
    const totalDiff = cashDiff + transferDiff;

    const record: BlindCashCloseRecord = {
      id: `close-${Date.now()}`,
      date: today,
      closedAtIso: new Date().toISOString(),
      closedBy: quickSession?.displayName || currentUser.name,
      countedCash,
      countedTransfers,
      expectedCash,
      expectedTransfers,
      cashDiff,
      transferDiff,
      totalDiff,
      notes: payload.notes?.trim() || undefined,
    };

    setBlindCashCloses((prev) => {
      const next = [record, ...prev].slice(0, 60);
      mutatedKeysRef.current.add('blindCashCloses');
      void idbSet('blindCashCloses', next);
      try {
        localStorage.setItem('sj_blind_cash_closes_v1', JSON.stringify(next));
      } catch {}
      return next;
    });

    if (firebaseUser) {
      const closeDoc = { ...record, ...ownershipMetaForScope('sj_creative') };
      void setDoc(doc(db, 'blindCashCloses', record.id), stripUndefined(closeDoc)).catch((err) => {
        console.error('Error sincronizando cierre ciego en Firestore:', err);
      });
    }

    showToast(
      totalDiff === 0
        ? 'Cierre de turno cuadrado exacto ($0 diferencia). Registrado para el Dueño.'
        : `Cierre registrado con diferencia de ${totalDiff > 0 ? '+' : ''}$${totalDiff.toLocaleString('es-CO')} COP.`,
      totalDiff === 0 ? 'success' : 'warning'
    );
    return record;
  };

  const reportLaserScrap = async (payload: {
    materialId?: string;
    materialName: string;
    widthCm: number;
    heightCm: number;
    reason: LaserScrapReason;
    notes?: string;
  }): Promise<LaserScrapReport> => {
    const wCm = Math.max(1, Number(payload.widthCm) || 1);
    const hCm = Math.max(1, Number(payload.heightCm) || 1);
    const areaCm2 = Math.round(wCm * hCm);

    const matchedMat = payload.materialId
      ? materials.find((m) => m.id === payload.materialId)
      : materials.find(
          (m) =>
            m.negocioId === 'sj_creative' &&
            m.name.toLowerCase().includes(payload.materialName.toLowerCase().slice(0, 8))
        );

    const sheetCm2 =
      matchedMat && matchedMat.sheetWidthMm > 0 && matchedMat.sheetHeightMm > 0
        ? (matchedMat.sheetWidthMm / 10) * (matchedMat.sheetHeightMm / 10)
        : 21000;
    const sheetFractionDeducted = Math.max(0.01, Number((areaCm2 / sheetCm2).toFixed(3)));
    const estimatedCostCop = Math.round(sheetFractionDeducted * (matchedMat?.unitCost || 95000));

    if (matchedMat) {
      await updateMaterialStock(matchedMat.id, -sheetFractionDeducted);
    }

    const report: LaserScrapReport = {
      id: `scrap-${Date.now()}`,
      date: getColombiaDateIso(),
      reportedAtIso: new Date().toISOString(),
      reportedBy: quickSession?.displayName || currentUser.name,
      materialId: matchedMat?.id,
      materialName: matchedMat?.name || payload.materialName,
      widthCm: wCm,
      heightCm: hCm,
      areaCm2,
      sheetFractionDeducted,
      estimatedCostCop,
      reason: payload.reason,
      notes: payload.notes?.trim() || undefined,
    };

    setScrapReports((prev) => {
      const next = [report, ...prev].slice(0, 120);
      mutatedKeysRef.current.add('scrapReports');
      void idbSet('scrapReports', next);
      try {
        localStorage.setItem('sj_laser_scrap_reports_v1', JSON.stringify(next));
      } catch {}
      return next;
    });

    if (firebaseUser) {
      try {
        await setDoc(
          doc(db, 'scrapReports', report.id),
          stripUndefined({ ...report, ...ownershipMetaForScope('sj_creative') })
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `scrapReports/${report.id}`);
      }
    }

    showToast(
      `Merma registrada (${wCm}×${hCm} cm en ${report.materialName}) y descontada de bodega.`,
      'warning'
    );
    return report;
  };

  const weeklyScrapPercent = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recentScrapArea = scrapReports
      .filter((r) => new Date(r.reportedAtIso).getTime() >= sevenDaysAgo)
      .reduce((acc, r) => acc + r.areaCm2, 0);

    const recentOrdersSheetsCm2 = workOrders
      .filter((o) => {
        if (o.negocioResponsable !== 'sj_creative') return false;
        const d = new Date(o.completedAt || o.createdAt).getTime();
        return Number.isFinite(d) && d >= sevenDaysAgo;
      })
      .reduce((acc, o) => {
        const sheets = o.laserDetails?.sheetsUsed || 0.25;
        return acc + sheets * 21000;
      }, 0);

    const denominator = Math.max(21000, recentOrdersSheetsCm2 + recentScrapArea);
    return Number(((recentScrapArea / denominator) * 100).toFixed(1));
  }, [scrapReports, workOrders]);

  const assignOffcutToProduction = async (payload: {
    offcutId: string;
    usedWidthMm: number;
    usedHeightMm: number;
    contextLabel?: string;
  }): Promise<{ consumedFully: boolean; remainingLabel?: string }> => {
    const target = offcuts.find((o) => o.id === payload.offcutId);
    if (!target) {
      showToast('Retal no encontrado en bodega.', 'warning');
      return { consumedFully: true };
    }

    const origLong = Math.max(target.widthMm, target.heightMm);
    const origShort = Math.min(target.widthMm, target.heightMm);
    const usedLong = Math.max(payload.usedWidthMm, payload.usedHeightMm);
    const usedShort = Math.min(payload.usedWidthMm, payload.usedHeightMm);

    // Compute largest clean rectangular leftover after guillotine cut
    const remStripA = { w: Math.max(0, origLong - usedLong), h: origShort };
    const remStripB = { w: origLong, h: Math.max(0, origShort - usedShort) };
    const bestRem =
      remStripA.w * remStripA.h >= remStripB.w * remStripB.h ? remStripA : remStripB;
    const keepRemnant = bestRem.w >= 120 && bestRem.h >= 120;

    if (keepRemnant) {
      const nextW = Math.round(bestRem.w);
      const nextH = Math.round(bestRem.h);
      const nextOffcuts = offcuts.map((o) =>
        o.id === target.id
          ? {
              ...o,
              widthMm: nextW,
              heightMm: nextH,
              notes: `Sobrante actualizado tras ${payload.contextLabel || 'producción'} (${new Date().toLocaleDateString('es-CO', { timeZone: COLOMBIA_TIMEZONE })})`,
            }
          : o
      );
      setOffcuts(nextOffcuts);
      persistCollection('offcuts', nextOffcuts);
      if (firebaseUser) {
        try {
          await updateDoc(doc(db, 'offcuts', target.id), {
            widthMm: nextW,
            heightMm: nextH,
          });
        } catch {}
      }
      const remLabel = `${(nextW / 10).toFixed(1)}×${(nextH / 10).toFixed(1)} cm`;
      showToast(
        `Retal asignado (${target.materialName}). Sobrante útil actualizado a ${remLabel} en ${target.locationShelf}.`,
        'success'
      );
      return { consumedFully: false, remainingLabel: remLabel };
    }

    await useOffcut(target.id);
    showToast(
      `Retal ${target.materialName} (${target.locationShelf}) asignado y consumido sin descontar lámina nueva.`,
      'success'
    );
    return { consumedFully: true };
  };

  const scheduleArtesanoVisitLead = async (payload: {
    clientName: string;
    clientPhone: string;
    address: string;
    projectNotes: string;
    visitDate: string;
  }): Promise<WorkOrder> => {
    const order = await createDirectOrder({
      negocioResponsable: 'el_artesano',
      clientName: payload.clientName.trim() || 'Cliente Visita Medidas',
      clientPhone: payload.clientPhone.trim() || '+57 ',
      title: `Visita de Medidas · ${payload.clientName.trim()}`,
      materialSpecs: 'Por definir en toma de medidas (Melamina / Carpintería)',
      description: `Dirección de obra: ${payload.address.trim() || 'Por confirmar'}. ${payload.projectNotes.trim()}`,
      quantity: 1,
      totalAmount: 0,
      depositPaid: 0,
      promiseDate: payload.visitDate,
      promiseTime: '10:00',
      priority: 'normal',
    });
    showToast(
      `Visita de medidas agendada en bandeja de El Artesano para ${payload.visitDate}.`,
      'success'
    );
    return order;
  };

  const exportDatabaseBackup = () => {
    if (workstationProfile !== 'dueno' && workstationProfile !== 'admin_tecnico') {
      showToast('Solo Gerencia o Admin Técnico puede exportar respaldos de base de datos.', 'warning');
      return;
    }
    const { stationPinCode: _pinCode, stationPinHashes: _pinHashes, ...safeSettings } = settings;
    const safeStaff = staffMembers.map(({ pinCode: _staffPin, ...rest }) => rest);
    const backup = {
      schemaVersion: 3,
      exportedAtIso: new Date().toISOString(),
      exportedBy: quickSession?.displayName || currentUser.name,
      app: 'SJ Creative + Taller El Artesano ERP',
      securityNote: 'Credenciales y PINs excluidos por seguridad.',
      data: {
        settings: safeSettings,
        ruijieMachine,
        laserParams,
        staffMembers: safeStaff,
        dynamicRoles,
        materials,
        offcuts,
        clients,
        quotes,
        workOrders,
        catalogProducts,
        attendanceRecords,
        transactions,
        purchases,
        approvalRequests,
        interCompanyEntries,
        blindCashCloses,
        scrapReports,
        notifications,
      },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sj-creative-artesano-backup-${getColombiaDateIso()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Respaldo JSON descargado (PINs y credenciales excluidos).', 'success');
  };

  const updateRuijieStatus = async (patch: Partial<Machine>) => {
    setRuijieMachine((prev) => {
      const next = { ...prev, ...patch };
      persistCollection('ruijieMachine', next);
      return next;
    });
    showToast('Estado de Ruijie ER-1390 actualizado.', 'info');
  };

  const logLaserMaintenanceMinutes = (minutes: number, avgPowerPct = 70) => {
    if (!Number.isFinite(minutes) || minutes <= 0) return;
    const clampedPower = Math.max(10, Math.min(100, Number(avgPowerPct) || 70));
    const roundedActual = Math.max(0.5, Number(minutes.toFixed(1)));
    const weightedMinutes = Math.max(
      0.2,
      Number((roundedActual * (clampedPower / 100)).toFixed(2))
    );
    setRuijieMachine((prev) => {
      const nextCycleActual = Number(((prev.maintenanceCycleMinutes || 0) + roundedActual).toFixed(1));
      const nextCycleWeighted = Number(
        ((prev.weightedMaintenanceMinutes ?? prev.maintenanceCycleMinutes ?? 0) + weightedMinutes).toFixed(2)
      );
      const nextTubeHours = Number((prev.tubeHours + roundedActual / 60).toFixed(2));
      const nextWeightedTubeHours = Number(
        ((prev.weightedTubeHours ?? prev.tubeHours) + weightedMinutes / 60).toFixed(2)
      );
      const next: Machine = {
        ...prev,
        maintenanceCycleMinutes: nextCycleActual,
        weightedMaintenanceMinutes: nextCycleWeighted,
        tubeHours: nextTubeHours,
        weightedTubeHours: nextWeightedTubeHours,
      };
      persistCollection('ruijieMachine', next);
      if (nextCycleWeighted >= 900) {
        showToast(
          'Mantenimiento preventivo Ruijie 1390 (15 h equivalentes de tubo CO2): limpiar lente focal, espejos y revisar nivel de agua del chiller.',
          'warning'
        );
      }
      return next;
    });
  };

  const resetLaserMaintenanceCycle = () => {
    const nowIso = new Date().toISOString();
    setRuijieMachine((prev) => {
      const next: Machine = {
        ...prev,
        maintenanceCycleMinutes: 0,
        weightedMaintenanceMinutes: 0,
        lastPreventiveResetIso: nowIso,
        lastMaintenanceDate: getColombiaDateIso(),
      };
      persistCollection('ruijieMachine', next);
      return next;
    });
    showToast('Mantenimiento preventivo Ruijie 1390 registrado. Contador ponderado reiniciado a 0.0 h eq.', 'success');
  };

  const saveLaserParam = async (param: Omit<LaserParameter, 'id'> & { id?: string }) => {
    if (workstationProfile === 'auxiliar_carpinteria') {
      showToast('No tienes permiso para modificar recetas de la Ruijie 1390.', 'warning');
      return;
    }
    const id = param.id || `lparam-${Date.now()}`;
    const full: LaserParameter = {
      ...param,
      id,
      machineId: 'ruijie-1390',
      ...ownershipMetaForScope('laser'),
    };
    const nextList = laserParams.some((p) => p.id === id)
      ? laserParams.map((p) => (p.id === id ? full : p))
      : [full, ...laserParams];
    setLaserParams(nextList);
    persistCollection('laserParams', nextList);
    if (!firebaseUser) {
      showToast('Parámetro LightBurn guardado.', 'success');
      return;
    }
    try {
      await setDoc(doc(db, 'laserParams', id), stripUndefined(full));
      showToast('Parámetro LightBurn guardado.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `laserParams/${id}`);
    }
  };

  const deleteLaserParam = async (id: string) => {
    if (workstationProfile !== 'dueno' && workstationProfile !== 'admin_tecnico') {
      showToast('Solo Gerencia o Admin Técnico puede eliminar recetas láser.', 'warning');
      return;
    }
    const nextList = laserParams.filter((p) => p.id !== id);
    setLaserParams(nextList);
    persistCollection('laserParams', nextList);
    if (!firebaseUser) {
      showToast('Parámetro eliminado.', 'info');
      return;
    }
    try {
      await deleteDoc(doc(db, 'laserParams', id));
      showToast('Parámetro eliminado.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `laserParams/${id}`);
    }
  };

  const addMaterial = async (mat: Omit<Material, 'id'>) => {
    if (workstationProfile !== 'dueno' && workstationProfile !== 'admin_tecnico') {
      showToast('No tienes permiso para crear materiales en este negocio.', 'warning');
      return;
    }
    const id = `mat-${Date.now()}`;
    const full: Material = { ...mat, id, ...ownershipMetaForScope(mat.negocioId) };
    const nextList = [full, ...materials];
    setMaterials(nextList);
    persistCollection('materials', nextList);
    if (!firebaseUser) {
      showToast('Material agregado al inventario.', 'success');
      return;
    }
    try {
      await setDoc(doc(db, 'materials', id), stripUndefined(full));
      showToast('Material agregado al inventario.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `materials/${id}`);
    }
  };

  const updateMaterialStock = async (id: string, deltaQty: number) => {
    const mat = materials.find((m) => m.id === id);
    if (!mat) return;
    if (workstationProfile === 'mostrador') {
      showToast('Mostrador tiene acceso solo lectura al inventario.', 'warning');
      return;
    }
    if (workstationProfile === 'auxiliar_carpinteria' && (mat.negocioId !== 'el_artesano' || deltaQty > 0)) {
      showToast('Auxiliar solo puede registrar consumo (-1) en El Artesano.', 'warning');
      return;
    }
    const nextQty = Math.max(0, Number((mat.stockQty + deltaQty).toFixed(2)));
    const nextList = materials.map((m) => (m.id === id ? { ...m, stockQty: nextQty } : m));
    setMaterials(nextList);
    persistCollection('materials', nextList);
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'materials', id), { stockQty: nextQty });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `materials/${id}`);
    }
  };

  const updateMaterial = async (id: string, patch: Partial<Material>) => {
    const mat = materials.find((m) => m.id === id);
    if (!mat) return;
    if (workstationProfile !== 'dueno' && workstationProfile !== 'admin_tecnico') {
      showToast('No tienes permiso para editar costos o ficha de este material.', 'warning');
      return;
    }
    const updated = { ...mat, ...patch, ...preserveOwnership(mat) };
    const nextList = materials.map((m) => (m.id === id ? updated : m));
    setMaterials(nextList);
    persistCollection('materials', nextList);
    if (!firebaseUser) return;
    try {
      await setDoc(doc(db, 'materials', id), stripUndefined(updated));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `materials/${id}`);
    }
  };

  const addOffcut = async (offcut: Omit<Offcut, 'id' | 'dateAdded'>) => {
    const id = `off-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const full: Offcut = {
      ...offcut,
      id,
      dateAdded: getColombiaDateIso(),
      ...ownershipMetaForScope(offcut.negocioId),
    };
    const nextOffcuts = [full, ...offcuts];
    setOffcuts(nextOffcuts);
    persistCollection('offcuts', nextOffcuts);
    if (!firebaseUser) {
      showToast('Retazo registrado en estantería.', 'success');
      return;
    }
    try {
      await setDoc(doc(db, 'offcuts', id), stripUndefined(full));
      showToast('Retazo registrado en estantería.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `offcuts/${id}`);
    }
  };

  const useOffcut = async (id: string) => {
    const nextOffcuts = offcuts.map((o) => (o.id === id ? { ...o, status: 'usado' as const } : o));
    setOffcuts(nextOffcuts);
    persistCollection('offcuts', nextOffcuts);
    if (!firebaseUser) {
      showToast('Retazo marcado como aprovechado.', 'success');
      return;
    }
    try {
      await updateDoc(doc(db, 'offcuts', id), { status: 'usado' });
      showToast('Retazo marcado como aprovechado.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `offcuts/${id}`);
    }
  };

  const applyBoardCutToInventory: WorkshopContextType['applyBoardCutToInventory'] = async (payload) => {
    const today = getColombiaDateIso();
    const targetMat = payload.materialId
      ? materials.find((m) => m.id === payload.materialId)
      : materials.find(
          (m) =>
            m.negocioId === 'el_artesano' &&
            m.name.toLowerCase() === payload.materialName.toLowerCase()
        );

    const previousStock = targetMat ? targetMat.stockQty : null;
    const boardsToDeduct = Math.max(0, Math.round(payload.boardsConsumed));
    const stockInsufficient = targetMat ? targetMat.stockQty < boardsToDeduct : false;
    const newStock =
      targetMat !== undefined
        ? Math.max(0, Number((targetMat.stockQty - boardsToDeduct).toFixed(2)))
        : null;

    const shelf = payload.locationShelf || 'Bodega El Artesano · Rack Retales';
    const baseTs = Date.now();
    const newOffcuts: Offcut[] = payload.retales.map((ret, idx) => ({
      id: `ret-${baseTs}-${idx}-${Math.floor(Math.random() * 900 + 100)}`,
      materialId: targetMat?.id || payload.materialId || 'despiece-tablero',
      materialName: targetMat?.name || payload.materialName,
      category: targetMat?.category || 'Tablero_Carpinteria',
      negocioId: 'el_artesano',
      thicknessMm: targetMat?.thicknessMm || payload.thicknessMm || 15,
      widthMm: Math.round(ret.largoMm),
      heightMm: Math.round(ret.anchoMm),
      locationShelf: shelf,
      status: 'disponible',
      dateAdded: today,
      notes: `${payload.ordenTrabajoRef} · Tablero #${ret.tableroNumero} · ${ret.areaM2.toFixed(2)} m²`,
      ...ownershipMetaForScope('el_artesano'),
    }));

    const consumedIds = Array.from(new Set(payload.consumedOffcutIds || []));

    if (targetMat && boardsToDeduct > 0 && newStock !== null) {
      const nextMats = materials.map((m) => (m.id === targetMat.id ? { ...m, stockQty: newStock } : m));
      setMaterials(nextMats);
      persistCollection('materials', nextMats);
    }
    if (consumedIds.length > 0 || newOffcuts.length > 0) {
      const nextOffs = [
        ...newOffcuts,
        ...offcuts.map((o) => (consumedIds.includes(o.id) ? { ...o, status: 'usado' as const } : o)),
      ];
      setOffcuts(nextOffs);
      persistCollection('offcuts', nextOffs);
    }
    if (firebaseUser) {
      try {
        const batch = writeBatch(db);
        if (targetMat && boardsToDeduct > 0 && newStock !== null) {
          batch.update(doc(db, 'materials', targetMat.id), { stockQty: newStock });
        }
        consumedIds.forEach((offId) => {
          batch.update(doc(db, 'offcuts', offId), { status: 'usado' });
        });
        newOffcuts.forEach((off) => {
          batch.set(doc(db, 'offcuts', off.id), stripUndefined(off));
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'materials/offcuts:board-cut');
        throw err;
      }
    }

    const partsMsg: string[] = [];
    if (consumedIds.length > 0) {
      partsMsg.push(`${consumedIds.length} retal(es) aprovechado(s)`);
    }
    if (targetMat && boardsToDeduct > 0) {
      partsMsg.push(`-${boardsToDeduct} lámina(s) nueva(s) de ${targetMat.name} (stock: ${newStock})`);
    }
    if (newOffcuts.length > 0) {
      partsMsg.push(`+${newOffcuts.length} retal(es) útil(es) al inventario`);
    }

    if (stockInsufficient) {
      showToast(
        `Alerta stock insuficiente: ${partsMsg.join(' · ')}. Reponer material.`,
        'warning'
      );
    } else if (targetMat && newStock !== null && newStock <= targetMat.minStockAlert && boardsToDeduct > 0) {
      showToast(
        `Corte aplicado (${partsMsg.join(' · ')}). Stock en nivel mínimo.`,
        'warning'
      );
    } else if (partsMsg.length > 0) {
      showToast(`Inventario actualizado: ${partsMsg.join(' · ')}.`, 'success');
    }

    return {
      materialName: targetMat?.name || payload.materialName,
      previousStock,
      newStock,
      stockInsufficient,
      boardsDeducted: targetMat ? boardsToDeduct : 0,
      retalesReutilizadosCount: consumedIds.length,
      retalesAddedCount: newOffcuts.length,
      registeredOffcutIds: newOffcuts.map((o) => o.id),
    };
  };

  const addClient = async (clientData: Omit<Client, 'id' | 'ordersCount' | 'totalSpent' | 'createdAt'>): Promise<Client> => {
    const id = `cli-${Date.now()}`;
    const newClient: Client = {
      ...clientData,
      id,
      ordersCount: 0,
      totalSpent: 0,
      createdAt: getColombiaDateIso(),
      followUpStatus: 'al_dia',
      ...ownershipMeta(),
    };
    const nextClients = [newClient, ...clients];
    setClients(nextClients);
    persistCollection('clients', nextClients);
    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'clients', id), stripUndefined(newClient));
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `clients/${id}`);
      }
    }
    showToast(`Cliente ${newClient.name} guardado en CRM.`, 'success');
    return newClient;
  };

  const updateClient = async (id: string, patch: Partial<Client>) => {
    const existing = clients.find((c) => c.id === id);
    if (!existing) return;
    const updated = { ...existing, ...patch, ...preserveOwnership(existing) };
    const nextClients = clients.map((c) => (c.id === id ? updated : c));
    setClients(nextClients);
    persistCollection('clients', nextClients);
    if (!firebaseUser) return;
    try {
      await setDoc(doc(db, 'clients', id), stripUndefined(updated));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `clients/${id}`);
    }
  };

  const saveQuote = async (quoteData: Omit<Quote, 'id' | 'folio' | 'orderNumber'>): Promise<Quote> => {
    const id = `cot-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const year = getColombiaDateIso().slice(0, 4);
    const maxNum = quotes.reduce((max, item) => {
      const match = (item.folio || item.orderNumber || '').match(/(\d+)$/);
      const parsed = match ? parseInt(match[1], 10) : 0;
      return Number.isNaN(parsed) ? max : Math.max(max, parsed);
    }, 0);
    const num = maxNum + 1;
    const folio = `COT-${year}-${String(num).padStart(3, '0')}`;
    const orderNumber = `COT-${String(num).padStart(3, '0')}`;
    const full: Quote = {
      ...quoteData,
      id,
      folio,
      orderNumber,
      materialKey: quoteData.materialKey || quoteData.laserDetails?.materialKey || quoteData.items?.[0]?.materialId,
      ...ownershipMetaForScope(quoteData.negocioResponsable),
    };
    setQuotes((prev) => {
      const next = [full, ...prev.filter((item) => item.id !== id)];
      persistCollection('quotes', next);
      return next;
    });
    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'quotes', id), stripUndefined(full));
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `quotes/${id}`);
      }
    }
    showToast(`Cotización ${folio} guardada (${full.negocioResponsable === 'sj_creative' ? 'SJ Creative' : 'El Taller del Artesano'}).`, 'success');
    return full;
  };

  const updateQuoteStatus = async (id: string, status: Quote['status']) => {
    setQuotes((prev) => {
      const next = prev.map((q) => (q.id === id ? { ...q, status } : q));
      persistCollection('quotes', next);
      return next;
    });
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'quotes', id), { status });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `quotes/${id}`);
    }
  };

  const createDirectOrder = async (payload: {
    negocioResponsable: NegocioId;
    quoteId?: string;
    clientId?: string;
    clientName: string;
    clientPhone: string;
    title: string;
    materialSpecs: string;
    description: string;
    quantity: number;
    totalAmount: number;
    depositPaid: number;
    promiseDate: string;
    promiseTime: string;
    priority: WorkOrderPriority;
    paymentMethod?: PaymentMethod;
    referenceCode?: string;
    receiptImageUrl?: string;
    receiptImageName?: string;
    referencePhotos?: ReferencePhoto[];
    carpentryDespiece?: CarpentryDespiece;
    laserDetails?: WorkOrder['laserDetails'];
    clientSpecsApproved?: boolean;
  }): Promise<WorkOrder> => {
    if (workstationProfile === 'operador_laser') {
      showToast('Operador Láser no puede crear órdenes comerciales.', 'warning');
      throw new Error('Permiso denegado');
    }

    const safeTotal = Math.max(0, Number(payload.totalAmount) || 0);
    const rawDeposit = Math.max(0, Number(payload.depositPaid) || 0);
    if (rawDeposit > safeTotal) {
      showToast('El anticipo no puede ser mayor al valor total del pedido.', 'error');
      throw new Error('Anticipo mayor al total');
    }
    const isInternalArtesanoCheck = payload.title.trim().startsWith('[Interno Artesano]');
    if (
      workstationProfile === 'mostrador' &&
      !isInternalArtesanoCheck &&
      safeTotal > 0 &&
      rawDeposit < Math.ceil(safeTotal * 0.5)
    ) {
      const minRequired = Math.ceil(safeTotal * 0.5);
      showToast(
        `Mostrador requiere un abono mínimo del 50% ($${minRequired.toLocaleString('es-CO')} COP) para enviar a producción.`,
        'warning'
      );
      throw new Error('Anticipo menor al 50% requerido en Mostrador');
    }
    const safeDeposit = rawDeposit;
    const payMethod: PaymentMethod = payload.paymentMethod || 'efectivo';
    const isDigital =
      payMethod === 'transferencia' ||
      payMethod === 'nequi_daviplata' ||
      payMethod === 'consignacion';
    const cleanRef = (payload.referenceCode || '').trim();
    if (safeDeposit > 0 && isDigital && cleanRef.length < 4 && !payload.receiptImageUrl) {
      showToast(
        'Para anticipos por Nequi, Transferencia o Consignación debes ingresar referencia (mín. 4 caracteres) o adjuntar foto del comprobante.',
        'error'
      );
      throw new Error('Falta comprobante o referencia de transferencia');
    }

    const nextNum = workOrders.reduce((max, o) => {
      const m = parseInt(o.orderNumber.replace(/\D/g, ''), 10);
      return Number.isNaN(m) ? max : Math.max(max, m);
    }, 29) + 1;
    const padded = String(nextNum).padStart(3, '0');
    const id = `ped-${padded}-${Date.now().toString().slice(-4)}`;
    const isSJ = payload.negocioResponsable === 'sj_creative';
    const initialStatus: WorkOrderStatus = isSJ ? 'en_cola' : 'pendiente_delegacion';
    const balanceDue = Math.max(0, safeTotal - safeDeposit);
    const nowIso = new Date().toISOString();

    const initialPaymentRecords: PaymentRecord[] =
      safeDeposit > 0
        ? [
            stripUndefined({
              id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              amount: safeDeposit,
              method: payMethod,
              dateIso: nowIso,
              registeredBy: currentUser.name,
              referenceCode: cleanRef || undefined,
              note: 'Anticipo inicial al crear orden',
              receiptUrl: payload.receiptImageUrl || undefined,
              receiptName: payload.receiptImageName || undefined,
            }),
          ]
        : [];

    const isInternalArtesano = payload.title.trim().startsWith('[Interno Artesano]');
    const auditEntries: AuditEntry[] = [
      {
        timestampIso: nowIso,
        userName: currentUser.name,
        field: payload.quoteId ? 'Aprobación Cotización → Pedido' : 'Creación Mostrador',
        oldValue: payload.quoteId || '-',
        newValue: `${isSJ ? 'SJ Creative (Ruijie 1390)' : 'Bandeja Gerencia El Artesano'} · Entrega ${payload.promiseDate} ${payload.promiseTime}${
          payload.clientSpecsApproved ? ' · Texto/ortografía/medidas aprobadas' : ''
        }`,
      },
    ];

    const newOrder: WorkOrder = {
      id,
      orderNumber: `PED-${padded}`,
      folio: `OT-${padded}`,
      quoteId: payload.quoteId,
      origen: isInternalArtesano ? 'interno_artesano' : 'mostrador',
      negocioResponsable: payload.negocioResponsable,
      thumbnailType: isSJ ? 'laser' : 'box',
      thumbnailText: payload.title.slice(0, 16),
      clientId: payload.clientId || 'cli-mostrador',
      clientName: payload.clientName.trim() || 'Cliente Mostrador',
      clientPhone: payload.clientPhone.trim() || '+57',
      title: payload.title.trim(),
      detailSpecs: payload.title.trim(),
      description: payload.description.trim(),
      machineId: isSJ ? 'ruijie-1390' : 'taller-artesano',
      machineName: isSJ ? 'Láser Ruijie ER-1390' : 'Taller Creativo El Artesano',
      materialSpecs: payload.materialSpecs.trim() || (isSJ ? 'Acrílico / MDF Láser' : 'Madera / Tablero RH'),
      quantity: payload.quantity || 1,
      priority: payload.priority,
      status: initialStatus,
      alertLabel: computeAlertLabel(payload.promiseDate, initialStatus),
      totalAmount: safeTotal,
      depositPaid: safeDeposit,
      balanceDue,
      promiseDate: payload.promiseDate,
      promiseTime: payload.promiseTime || '17:00',
      createdAt: getColombiaDateIso(),
      assignedWorkerId: isSJ ? 'user-wilfran' : undefined,
      assignedWorkerName: isSJ ? 'Wilfran Andrés' : undefined,
      referencePhotos: payload.referencePhotos || [],
      paymentRecords: initialPaymentRecords,
      carpentryDespiece: payload.carpentryDespiece,
      laserDetails: payload.laserDetails,
      auditTrail: auditEntries,
      technicalChecklist: {
        dxfChecked: Boolean(payload.laserDetails?.attachedSvg),
        materialReserved: false,
        machineSetup: false,
        cutDone: false,
        finishCleaned: false,
        packagingDone: false,
        clientNotified: false,
        paidInFull: safeTotal > 0 && balanceDue === 0,
      },
      ...ownershipMetaForScope(payload.negocioResponsable),
    };

    const orderSizeCheck = assertFirestorePayloadUnderLimit(newOrder, `la orden ${newOrder.orderNumber}`);
    if (!orderSizeCheck.ok) {
      showToast(orderSizeCheck.message, 'error');
      throw new Error(orderSizeCheck.message);
    }

    setWorkOrders((prev) => {
      const next = [newOrder, ...prev];
      persistCollection('workOrders', next);
      return next;
    });

    let depositTx: FinancialTransaction | null = null;
    if (safeDeposit > 0) {
      const txId = `tx-${Date.now()}`;
      const createdDepositTx: FinancialTransaction = stripUndefined({
        id: txId,
        date: newOrder.createdAt,
        registeredAtTime: getColombiaTimeHHMM(),
        type: 'ingreso_venta' as const,
        ledger: payload.negocioResponsable,
        category: isSJ ? 'Anticipo Corte Láser' : 'Anticipo Carpintería',
        amount: safeDeposit,
        paymentMethod: payMethod,
        description: `Anticipo ${newOrder.orderNumber} · ${newOrder.title} (${newOrder.clientName})${cleanRef ? ` · Ref: ${cleanRef}` : ''}`.slice(0, 300),
        orderId: newOrder.id,
        isReceipt: Boolean(payload.receiptImageUrl || cleanRef),
        receiptNumber: cleanRef || undefined,
        receiptImageUrl: payload.receiptImageUrl || undefined,
        receiptImageName: payload.receiptImageName || undefined,
        registeredBy: currentUser.name,
        ...ownershipMetaForScope(payload.negocioResponsable),
      });
      depositTx = createdDepositTx;
      setTransactions((prev) => {
        const next = [createdDepositTx, ...prev];
        persistCollection('transactions', next);
        return next;
      });
    }

    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'orders', id), stripUndefined(newOrder));
        if (depositTx) {
          await setDoc(doc(db, 'transactions', depositTx.id), stripUndefined(depositTx));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `orders/${id}`);
      }
    }

    showToast(
      `Orden ${newOrder.orderNumber} creada y enrutada a ${isSJ ? 'SJ Creative (Ruijie 1390)' : 'Bandeja Gerencia (El Artesano)'}.`,
      'success'
    );
    return newOrder;
  };

  const convertQuoteToWorkOrder = async (
    quoteId: string,
    depositPaid: number,
    promiseDate?: string,
    promiseTime?: string,
    paymentInfo?: {
      paymentMethod?: PaymentMethod;
      referenceCode?: string;
      receiptImageUrl?: string;
      receiptImageName?: string;
      workshopNotes?: string;
      clientSpecsApproved?: boolean;
      quoteOverride?: Quote;
    }
  ): Promise<WorkOrder | null> => {
    const q = paymentInfo?.quoteOverride || quotes.find((item) => item.id === quoteId);
    if (!q) return null;

    // Bloqueo estricto anti-duplicados SOLO cuando existe una orden real activa/registrada
    const existingOrder =
      (q.linkedOrderId ? workOrders.find((o) => o.id === q.linkedOrderId) : undefined) ||
      workOrders.find((o) => o.quoteId === q.id) ||
      (q.linkedOrderNumber ? workOrders.find((o) => o.orderNumber === q.linkedOrderNumber) : undefined);

    if (existingOrder) {
      showToast(
        `Esta cotización ya tiene la orden ${existingOrder.orderNumber} generada. No se permiten duplicados.`,
        'warning'
      );
      return existingOrder;
    }

    // Respetar gate de descuentos >15% para Mostrador
    if (workstationProfile === 'mostrador' && (q.discountPercent || 0) > 15) {
      showToast(
        'Bloqueado: descuentos >15% requieren aprobación del Dueño.',
        'warning'
      );
      return null;
    }

    // Validación de umbral ($10.000 COP) únicamente para pedidos personalizados SJ Creative (nunca en estándar/vitrina)
    const isCustomSjQuote =
      q.negocioResponsable === 'sj_creative' &&
      (q.items?.some((it) => it.lane === 'personalizado_detal') ||
        !q.items?.some((it) => it.lane === 'estandar_mayorista' || it.lane === 'estandar_catalogo'));

    if (isCustomSjQuote && q.total > 0 && q.total < CUSTOM_ORDER_MIN_THRESHOLD_COP) {
      showToast(buildLowCustomQuoteAlertMessage(q.total), 'warning');
      return null;
    }

    const fallbackDate = getColombiaDateOffsetIso(q.estimatedDays || 4);

    const summarySpecs =
      q.negocioResponsable === 'el_artesano' && q.carpentryDespiece
        ? `${q.carpentryDespiece.pieces.length} piezas (${q.carpentryDespiece.source === 'sketchcut' ? 'SketchCut' : 'Manual'})`
        : q.items.map((i) => `${i.materialName} (${i.thicknessMm}mm)`).join(' · ') || 'Según cotización';

    const mergedNotes = (paymentInfo?.workshopNotes ?? q.notes ?? '').trim();
    const resolvedMaterialKey =
      q.materialKey || q.laserDetails?.materialKey || q.items?.[0]?.materialId;
    const enrichedLaserDetails = q.laserDetails
      ? {
          ...q.laserDetails,
          materialKey: resolvedMaterialKey || q.laserDetails.materialKey,
        }
      : undefined;

    const created = await createDirectOrder({
      negocioResponsable: q.negocioResponsable,
      quoteId: q.id,
      clientId: q.clientId,
      clientName: q.clientName,
      clientPhone: q.clientPhone,
      title: q.title,
      materialSpecs: summarySpecs,
      description: mergedNotes || q.title,
      quantity: q.items.reduce((s, i) => s + i.quantity, 0) || 1,
      totalAmount: q.total,
      depositPaid,
      paymentMethod: paymentInfo?.paymentMethod,
      referenceCode: paymentInfo?.referenceCode,
      receiptImageUrl: paymentInfo?.receiptImageUrl,
      receiptImageName: paymentInfo?.receiptImageName,
      promiseDate: promiseDate || q.promiseDate || fallbackDate,
      promiseTime: promiseTime || q.promiseTime || '17:00',
      priority: 'normal',
      referencePhotos: q.referencePhotos,
      carpentryDespiece: q.carpentryDespiece,
      laserDetails: enrichedLaserDetails,
      clientSpecsApproved: paymentInfo?.clientSpecsApproved,
    });

    if (created) {
      const approvedAtIso = new Date().toISOString();
      const updatedQuotePatch = {
        status: 'aprobada' as const,
        linkedOrderId: created.id,
        linkedOrderNumber: created.orderNumber,
        approvedAtIso,
        clientSpecsApproved: Boolean(paymentInfo?.clientSpecsApproved),
      };

      setQuotes((prev) => {
        const existsInState = prev.some((item) => item.id === q.id);
        const next = existsInState
          ? prev.map((item) => (item.id === q.id ? { ...item, ...updatedQuotePatch } : item))
          : [{ ...q, ...updatedQuotePatch }, ...prev];
        persistCollection('quotes', next);
        return next;
      });

      if (firebaseUser) {
        try {
          await updateDoc(doc(db, 'quotes', q.id), updatedQuotePatch);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `quotes/${q.id}`);
        }
      }
    }
    return created;
  };

  const updateOrderInline = async (
    id: string,
    patch: Partial<
      Pick<
        WorkOrder,
        | 'promiseDate'
        | 'promiseTime'
        | 'status'
        | 'priority'
        | 'totalAmount'
        | 'depositPaid'
        | 'operatorNotes'
        | 'carpentryDespiece'
        | 'laserDetails'
        | 'description'
        | 'materialSpecs'
        | 'referencePhotos'
        | 'assignedWorkerId'
        | 'assignedWorkerName'
        | 'delegatedBy'
        | 'title'
        | 'quantity'
      >
    >,
    customNote?: string
  ) => {
    const existing = workOrders.find((w) => w.id === id);
    if (!existing) return;

    const nextDate = patch.promiseDate ?? existing.promiseDate;
    const nextTime = patch.promiseTime ?? existing.promiseTime;
    const nextStatus = patch.status ?? existing.status;
    const nextTotal =
      patch.totalAmount !== undefined ? Math.max(0, patch.totalAmount) : existing.totalAmount;
    const nextDeposit =
      patch.depositPaid !== undefined
        ? Math.min(nextTotal > 0 ? nextTotal : patch.depositPaid, Math.max(0, patch.depositPaid))
        : existing.depositPaid;
    const nextBalance = Math.max(0, nextTotal - nextDeposit);
    const sanitizedPhotos =
      patch.referencePhotos !== undefined
        ? patch.referencePhotos.slice(0, 3)
        : existing.referencePhotos;

    const newAuditEntries: AuditEntry[] = [];
    const nowIso = new Date().toISOString();

    if (patch.totalAmount !== undefined && patch.totalAmount !== existing.totalAmount) {
      newAuditEntries.push({
        timestampIso: nowIso,
        userName: currentUser.name,
        field: 'Monto Total',
        oldValue: `$${existing.totalAmount.toLocaleString('es-CO')}`,
        newValue: `$${nextTotal.toLocaleString('es-CO')}`,
      });
    }

    if (patch.promiseDate && patch.promiseDate !== existing.promiseDate) {
      newAuditEntries.push({
        timestampIso: nowIso,
        userName: currentUser.name,
        field: 'Fecha Límite',
        oldValue: existing.promiseDate,
        newValue: patch.promiseDate,
      });
    }
    if (patch.promiseTime && patch.promiseTime !== existing.promiseTime) {
      newAuditEntries.push({
        timestampIso: nowIso,
        userName: currentUser.name,
        field: 'Hora Límite',
        oldValue: existing.promiseTime,
        newValue: patch.promiseTime,
      });
    }
    if (patch.status && patch.status !== existing.status) {
      newAuditEntries.push({
        timestampIso: nowIso,
        userName: currentUser.name,
        field: 'Estado Producción',
        oldValue: existing.status,
        newValue: patch.status,
      });
    }
    if (patch.depositPaid !== undefined && patch.depositPaid !== existing.depositPaid) {
      newAuditEntries.push({
        timestampIso: nowIso,
        userName: currentUser.name,
        field: 'Abono Registrado',
        oldValue: `$${existing.depositPaid.toLocaleString('es-CO')}`,
        newValue: `$${nextDeposit.toLocaleString('es-CO')}`,
      });
    }
    if (
      patch.assignedWorkerName !== undefined &&
      patch.assignedWorkerName !== existing.assignedWorkerName
    ) {
      newAuditEntries.push({
        timestampIso: nowIso,
        userName: currentUser.name,
        field: 'Responsable',
        oldValue: existing.assignedWorkerName || 'Sin asignar',
        newValue: patch.assignedWorkerName || 'Sin asignar',
      });
    }
    if (
      patch.referencePhotos !== undefined &&
      (existing.referencePhotos?.length || 0) !== sanitizedPhotos?.length
    ) {
      newAuditEntries.push({
        timestampIso: nowIso,
        userName: currentUser.name,
        field: 'Fotos de Referencia',
        oldValue: `${existing.referencePhotos?.length || 0} foto(s)`,
        newValue: `${sanitizedPhotos?.length || 0} foto(s)`,
      });
    }
    if (
      (patch.description !== undefined && patch.description !== existing.description) ||
      (patch.materialSpecs !== undefined && patch.materialSpecs !== existing.materialSpecs) ||
      (patch.operatorNotes !== undefined && patch.operatorNotes !== existing.operatorNotes)
    ) {
      newAuditEntries.push({
        timestampIso: nowIso,
        userName: currentUser.name,
        field: 'Detalles Técnicos',
        oldValue: 'Actualización',
        newValue: 'Especificaciones y notas guardadas',
      });
    }
    if (customNote) {
      newAuditEntries.push({
        timestampIso: nowIso,
        userName: currentUser.name,
        field: 'Nota',
        oldValue: '-',
        newValue: customNote,
      });
    }

    // === Guardas RBAC centralizadas por perfil (Gerencia/Dueño tiene control total en ambos talleres) ===

    // Bloquear entrega de orden "Por cotizar" ($0) salvo orden interna Artesano -> SJ
    if (
      nextStatus === 'entregado' &&
      nextTotal <= 0 &&
      existing.origen !== 'interno_artesano'
    ) {
      showToast(
        'Esta orden está "Por cotizar" ($0). Define primero su precio antes de marcarla como entregada.',
        'warning'
      );
      return;
    }

    // Bloquear entrega con saldo pendiente en Mostrador (solo Gerencia/Admin puede autorizar excepciones)
    if (
      nextStatus === 'entregado' &&
      nextBalance > 0 &&
      workstationProfile === 'mostrador'
    ) {
      showToast(
        `Bloqueado: Esta orden tiene un saldo pendiente de $${nextBalance.toLocaleString('es-CO')} COP. Registra el pago antes de entregar o solicita autorización de Gerencia.`,
        'error'
      );
      return;
    }

    const shouldRestoreVitrina =
      nextStatus === 'cancelado' &&
      existing.status !== 'cancelado' &&
      existing.status !== 'entregado' &&
      !existing.vitrinaStockRestored &&
      Boolean(existing.vitrinaReservedItems && existing.vitrinaReservedItems.length > 0);

    // Mostrador SJ: puede actualizar fecha, hora, prioridad, notas, specs y estado en SJ (NO precio ni abono directo)
    if (workstationProfile === 'mostrador') {
      if (existing.negocioResponsable !== 'sj_creative') {
        showToast('Mostrador solo puede gestionar pedidos de SJ Creative.', 'warning');
        return;
      }
      const touchedRestrictedFinancial =
        (patch.totalAmount !== undefined && patch.totalAmount !== existing.totalAmount) ||
        (patch.depositPaid !== undefined && patch.depositPaid !== existing.depositPaid) ||
        (patch.assignedWorkerId !== undefined && patch.assignedWorkerId !== existing.assignedWorkerId);
      if (touchedRestrictedFinancial) {
        showToast(
          'Mostrador no puede alterar el valor total ni abonos directos aquí; usa "Registrar Pago" o solicita aprobación.',
          'warning'
        );
        return;
      }
      const mostradorOrder: WorkOrder = {
        ...existing,
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
        ...(patch.promiseDate !== undefined ? { promiseDate: patch.promiseDate } : {}),
        ...(patch.promiseTime !== undefined ? { promiseTime: patch.promiseTime } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.materialSpecs !== undefined ? { materialSpecs: patch.materialSpecs } : {}),
        ...(patch.operatorNotes !== undefined ? { operatorNotes: patch.operatorNotes } : {}),
        ...(patch.laserDetails !== undefined ? { laserDetails: patch.laserDetails } : {}),
        ...(patch.referencePhotos !== undefined ? { referencePhotos: sanitizedPhotos } : {}),
        ...(shouldRestoreVitrina ? { vitrinaStockRestored: true } : {}),
        alertLabel: nextStatus === 'cancelado' ? 'CANCELADO' : computeAlertLabel(nextDate, nextStatus),
        completedAt: nextStatus === 'entregado' ? existing.completedAt || getColombiaDateIso() : existing.completedAt,
        auditTrail: [...(existing.auditTrail || []), ...newAuditEntries].slice(-40),
        ...preserveOwnership(existing),
      };
      const sizeCheck = assertFirestorePayloadUnderLimit(mostradorOrder, `la orden ${existing.orderNumber}`);
      if (!sizeCheck.ok) {
        showToast(sizeCheck.message, 'error');
        return;
      }
      const nextOrders = workOrders.map((w) => (w.id === id ? mostradorOrder : w));
      setWorkOrders(nextOrders);
      persistCollection('workOrders', nextOrders);
      if (firebaseUser) {
        try {
          await setDoc(doc(db, 'orders', id), stripUndefined(mostradorOrder));
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `orders/${id}`);
        }
      }
      let restoredUnits = 0;
      if (shouldRestoreVitrina) {
        restoredUnits = await restoreVitrinaStockForOrder(existing);
      }
      showToast(
        restoredUnits > 0
          ? `Orden ${existing.orderNumber} cancelada y ${restoredUnits} und devueltas al stock de Vitrina.`
          : `Orden ${existing.orderNumber} actualizada.`,
        restoredUnits > 0 ? 'info' : 'success'
      );
      return;
    }

    // Operador Láser / Auxiliar Carpintería: solo avance operativo dentro de su negocio
    if (workstationProfile === 'operador_laser' || workstationProfile === 'auxiliar_carpinteria') {
      const expectedBusiness: NegocioId =
        workstationProfile === 'operador_laser' ? 'sj_creative' : 'el_artesano';
      if (existing.negocioResponsable !== expectedBusiness) {
        showToast('No tienes acceso a órdenes del otro negocio.', 'warning');
        return;
      }
      const restrictedFieldsTouched =
        (patch.promiseDate !== undefined && patch.promiseDate !== existing.promiseDate) ||
        (patch.promiseTime !== undefined && patch.promiseTime !== existing.promiseTime) ||
        (patch.priority !== undefined && patch.priority !== existing.priority) ||
        (patch.totalAmount !== undefined && patch.totalAmount !== existing.totalAmount) ||
        (patch.depositPaid !== undefined && patch.depositPaid !== existing.depositPaid) ||
        (patch.assignedWorkerId !== undefined && patch.assignedWorkerId !== existing.assignedWorkerId);

      if (restrictedFieldsTouched) {
        showToast('Tu estación solo puede actualizar avance operativo y notas técnicas.', 'warning');
        return;
      }

      const opOrder: WorkOrder = {
        ...existing,
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.operatorNotes !== undefined ? { operatorNotes: patch.operatorNotes } : {}),
        ...(patch.carpentryDespiece !== undefined ? { carpentryDespiece: patch.carpentryDespiece } : {}),
        ...(patch.laserDetails !== undefined ? { laserDetails: patch.laserDetails } : {}),
        alertLabel: computeAlertLabel(existing.promiseDate, nextStatus),
        completedAt: nextStatus === 'entregado' ? existing.completedAt || getColombiaDateIso() : existing.completedAt,
        auditTrail: [...(existing.auditTrail || []), ...newAuditEntries].slice(-40),
        ...preserveOwnership(existing),
      };

      const opSizeCheck = assertFirestorePayloadUnderLimit(opOrder, `la orden ${existing.orderNumber}`);
      if (!opSizeCheck.ok) {
        showToast(opSizeCheck.message, 'error');
        return;
      }

      const nextOrders = workOrders.map((w) => (w.id === id ? opOrder : w));
      setWorkOrders(nextOrders);
      persistCollection('workOrders', nextOrders);
      if (firebaseUser) {
        try {
          await setDoc(doc(db, 'orders', id), stripUndefined(opOrder));
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `orders/${id}`);
        }
      }
      showToast(`Orden ${existing.orderNumber} actualizada.`, 'success');
      return;
    }

    const updatedOrder: WorkOrder = {
      ...existing,
      ...patch,
      totalAmount: nextTotal,
      referencePhotos: sanitizedPhotos,
      depositPaid: nextDeposit,
      balanceDue: nextBalance,
      ...(shouldRestoreVitrina ? { vitrinaStockRestored: true } : {}),
      alertLabel: nextStatus === 'cancelado' ? 'CANCELADO' : computeAlertLabel(nextDate, nextStatus),
      completedAt: nextStatus === 'entregado' ? existing.completedAt || getColombiaDateIso() : existing.completedAt,
      auditTrail: [...(existing.auditTrail || []), ...newAuditEntries].slice(-40),
      technicalChecklist: {
        ...existing.technicalChecklist,
        paidInFull: nextTotal > 0 && nextBalance === 0,
      },
      ...preserveOwnership(existing),
    };

    const fullSizeCheck = assertFirestorePayloadUnderLimit(updatedOrder, `la orden ${existing.orderNumber}`);
    if (!fullSizeCheck.ok) {
      showToast(fullSizeCheck.message, 'error');
      return;
    }

    const nextOrders = workOrders.map((w) => (w.id === id ? updatedOrder : w));
    setWorkOrders(nextOrders);
    persistCollection('workOrders', nextOrders);

    const depositDelta = nextDeposit - existing.depositPaid;
    let deltaTx: FinancialTransaction | null = null;
    if (depositDelta > 0) {
      const txId = `tx-${Date.now()}`;
      deltaTx = {
        id: txId,
        date: getColombiaDateIso(),
        type: 'ingreso_venta',
        ledger: existing.negocioResponsable,
        category: existing.negocioResponsable === 'sj_creative' ? 'Abono / Saldo Láser' : 'Abono / Saldo Carpintería',
        amount: depositDelta,
        paymentMethod: 'efectivo',
        description: `Cobro ${existing.orderNumber} · ${existing.clientName}`,
        orderId: existing.id,
        registeredBy: currentUser.name,
        ...ownershipMetaForScope(existing.negocioResponsable),
      };
      const nextTxs = [deltaTx, ...transactions];
      setTransactions(nextTxs);
      persistCollection('transactions', nextTxs);
    }

    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'orders', id), stripUndefined(updatedOrder));
        if (deltaTx) {
          await setDoc(doc(db, 'transactions', deltaTx.id), stripUndefined(deltaTx));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${id}`);
      }
    }
    let restoredUnits = 0;
    if (shouldRestoreVitrina) {
      restoredUnits = await restoreVitrinaStockForOrder(existing);
    }
    showToast(
      restoredUnits > 0
        ? `Orden ${existing.orderNumber} cancelada y ${restoredUnits} und devueltas al stock de Vitrina.`
        : `Orden ${existing.orderNumber} actualizada.`,
      restoredUnits > 0 ? 'info' : 'success'
    );
  };

  const assignOrderResponsible = async (orderId: string, workerId: string | null) => {
    const existing = workOrders.find((w) => w.id === orderId);
    if (!existing) return;

    const worker = workerId ? staffMembers.find((s) => s.id === workerId) : null;
    const nowIso = new Date().toISOString();
    const audit: AuditEntry = {
      timestampIso: nowIso,
      userName: currentUser.name,
      field: 'Responsable',
      oldValue: existing.assignedWorkerName || 'Sin asignar',
      newValue: worker ? worker.name : 'Sin asignar',
    };

    let nextStatus: WorkOrderStatus = existing.status;
    if (worker && existing.status === 'pendiente_delegacion') {
      nextStatus =
        existing.negocioResponsable === 'el_artesano' ? 'carpinteria_ensamble' : 'en_cola';
    }

    const updated: WorkOrder = {
      ...existing,
      assignedWorkerId: worker ? worker.id : undefined,
      assignedWorkerName: worker ? worker.name : undefined,
      delegatedBy: worker ? currentUser.name : undefined,
      status: nextStatus,
      alertLabel: computeAlertLabel(existing.promiseDate, nextStatus),
      auditTrail: [...(existing.auditTrail || []), audit].slice(-40),
      ...preserveOwnership(existing),
    };

    const nextOrders = workOrders.map((w) => (w.id === orderId ? updated : w));
    setWorkOrders(nextOrders);
    persistCollection('workOrders', nextOrders);

    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'orders', orderId), stripUndefined(updated));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    }
    showToast(
      worker
        ? `${existing.orderNumber} asignada a ${worker.name}.`
        : `Responsable removido de ${existing.orderNumber}.`,
      'success'
    );
  };

  const delegateArtesanoOrder = async (orderId: string, workerId: string) => {
    await assignOrderResponsible(orderId, workerId);
  };

  const recordPayment = async (
    orderId: string,
    amount: number,
    method: PaymentMethod = 'efectivo',
    details?: {
      referenceCode?: string;
      note?: string;
      receiptUrl?: string;
      receiptName?: string;
    }
  ) => {
    const existing = workOrders.find((w) => w.id === orderId);
    if (!existing) return;

    if (workstationProfile === 'operador_laser' || workstationProfile === 'auxiliar_carpinteria') {
      showToast('Tu perfil no tiene permiso para registrar cobros.', 'warning');
      return;
    }
    if (workstationProfile === 'mostrador' && existing.negocioResponsable !== 'sj_creative') {
      showToast('Mostrador solo puede cobrar órdenes de SJ Creative.', 'warning');
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      showToast('Ingresa un monto de pago válido mayor a $0.', 'error');
      return;
    }

    // Micro-ajuste #1: Bloquear cobro si la orden está "Por cotizar" ($0)
    if (existing.totalAmount <= 0) {
      showToast(
        'Esta orden está "Por cotizar" ($0). Define un valor total mayor a $0 antes de registrar pagos.',
        'warning'
      );
      return;
    }

    // P0-8: Bloquear sobrecobro / doble cobro cuando saldo ya es $0
    if (existing.balanceDue <= 0) {
      showToast('Esta orden ya está pagada al 100% (saldo $0).', 'warning');
      return;
    }

    // P0-8: Exigir referencia >= 4 caracteres o comprobante en transferencias/Nequi/consignación
    const isDigital =
      method === 'transferencia' ||
      method === 'nequi_daviplata' ||
      method === 'consignacion';
    const cleanRef = (details?.referenceCode || '').trim();
    if (isDigital && cleanRef.length < 4 && !details?.receiptUrl) {
      showToast(
        'Para pagos por Nequi, Transferencia o Consignación ingresa una referencia (mín. 4 caracteres) o adjunta foto del comprobante.',
        'error'
      );
      return;
    }

    const validAdd = Math.min(existing.balanceDue, amount);
    if (validAdd <= 0) return;

    const nextDeposit = existing.depositPaid + validAdd;
    const nextBalance = Math.max(0, existing.totalAmount - nextDeposit);

    const nowIso = new Date().toISOString();
    const methodLabels: Record<PaymentMethod, string> = {
      efectivo: 'Efectivo',
      consignacion: 'Consignación',
      transferencia: 'Transferencia',
      nequi_daviplata: 'Nequi / Daviplata',
      tarjeta: 'Tarjeta',
    };

    const paymentEntry: PaymentRecord = stripUndefined({
      id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      amount: validAdd,
      method,
      dateIso: nowIso,
      registeredBy: currentUser.name,
      referenceCode: details?.referenceCode?.trim() || undefined,
      note: details?.note?.trim() || undefined,
      receiptUrl: details?.receiptUrl || undefined,
      receiptName: details?.receiptName || undefined,
    });

    const audit: AuditEntry = {
      timestampIso: nowIso,
      userName: currentUser.name,
      field: 'Pago Recibido',
      oldValue: `$${existing.depositPaid.toLocaleString('es-CO')}`,
      newValue: `+$${validAdd.toLocaleString('es-CO')} (${methodLabels[method]}${
        details?.receiptUrl ? ' · con comprobante' : ''
      })`,
    };

    const updated: WorkOrder = {
      ...existing,
      depositPaid: nextDeposit,
      balanceDue: nextBalance,
      paymentRecords: [...(existing.paymentRecords || []), paymentEntry].slice(-20),
      auditTrail: [...(existing.auditTrail || []), audit].slice(-40),
      technicalChecklist: {
        ...existing.technicalChecklist,
        paidInFull: existing.totalAmount > 0 && nextBalance === 0,
      },
      ...preserveOwnership(existing),
    };

    const nextOrders = workOrders.map((w) => (w.id === orderId ? updated : w));
    setWorkOrders(nextOrders);
    persistCollection('workOrders', nextOrders);

    const txId = `tx-${Date.now()}`;
    const paymentTx: FinancialTransaction = {
      id: txId,
      date: getColombiaDateIso(),
      type: 'ingreso_venta',
      ledger: existing.negocioResponsable,
      category: existing.negocioResponsable === 'sj_creative' ? 'Cobro Láser' : 'Cobro Carpintería',
      amount: validAdd,
      paymentMethod: method,
      description: `Pago ${existing.orderNumber} · ${existing.clientName}${
        details?.referenceCode ? ` (Ref: ${details.referenceCode.trim()})` : ''
      }`,
      orderId: existing.id,
      registeredBy: currentUser.name,
      ...ownershipMetaForScope(existing.negocioResponsable),
    };
    const nextTxs = [paymentTx, ...transactions];
    setTransactions(nextTxs);
    persistCollection('transactions', nextTxs);

    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'orders', orderId), stripUndefined(updated));
        await setDoc(doc(db, 'transactions', txId), stripUndefined(paymentTx));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    }
    showToast(
      `Pago de $${validAdd.toLocaleString('es-CO')} (${methodLabels[method]}) registrado en ${existing.orderNumber}.`,
      'success'
    );
  };

  const attachPaymentReceipt = async (
    orderId: string,
    paymentId: string,
    receiptUrl: string,
    receiptName: string
  ) => {
    const existing = workOrders.find((w) => w.id === orderId);
    if (!existing) return;
    const nowIso = new Date().toISOString();
    const nextRecords = (existing.paymentRecords || []).map((rec) =>
      rec.id === paymentId ? { ...rec, receiptUrl, receiptName } : rec
    );
    const audit: AuditEntry = {
      timestampIso: nowIso,
      userName: currentUser.name,
      field: 'Comprobante de Pago',
      oldValue: 'Adjunto',
      newValue: receiptName,
    };
    const updated: WorkOrder = {
      ...existing,
      paymentRecords: nextRecords,
      auditTrail: [...(existing.auditTrail || []), audit].slice(-40),
      ...preserveOwnership(existing),
    };
    const nextOrders = workOrders.map((w) => (w.id === orderId ? updated : w));
    setWorkOrders(nextOrders);
    persistCollection('workOrders', nextOrders);
    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'orders', orderId), stripUndefined(updated));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    }
    showToast('Comprobante de pago adjuntado al pedido.', 'success');
  };

  const toggleChecklistItem = async (orderId: string, itemKey: keyof WorkOrder['technicalChecklist']) => {
    const existing = workOrders.find((w) => w.id === orderId);
    if (!existing) return;
    const updatedChecklist = {
      ...existing.technicalChecklist,
      [itemKey]: !existing.technicalChecklist[itemKey],
    };
    const nextOrders = workOrders.map((w) =>
      w.id === orderId ? { ...w, technicalChecklist: updatedChecklist } : w
    );
    setWorkOrders(nextOrders);
    persistCollection('workOrders', nextOrders);
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'orders', orderId), { technicalChecklist: updatedChecklist });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const reportLaserExecution = async (
    orderId: string,
    report: {
      materialId?: string;
      sheetsUsed: number;
      tubeMinutes: number;
      wastePercent: number;
      powerPercent: number;
      speedMmS: number;
      passes: number;
      airPressure: number;
      lightBurnFile?: string;
      notes: string;
      markCompleted?: boolean;
    }
  ) => {
    const existing = workOrders.find((w) => w.id === orderId);
    if (!existing) return;

    const nextStatus: WorkOrderStatus = report.markCompleted ? 'listo_entrega' : 'mecanizado';
    const nowIso = new Date().toISOString();
    const audit: AuditEntry = {
      timestampIso: nowIso,
      userName: currentUser.name,
      field: 'Reporte Ruijie 1390',
      oldValue: existing.status,
      newValue: `${report.tubeMinutes} min · ${report.powerPercent}%/${report.speedMmS}mm/s · ${report.passes} pasadas · ${report.sheetsUsed} pliegos`,
    };

    const updated: WorkOrder = {
      ...existing,
      status: nextStatus,
      alertLabel: computeAlertLabel(existing.promiseDate, nextStatus),
      operatorNotes: report.notes || existing.operatorNotes,
      laserDetails: {
        lightBurnFile: report.lightBurnFile || existing.laserDetails?.lightBurnFile,
        dxfFileReady: true,
        powerPercent: report.powerPercent,
        speedMmS: report.speedMmS,
        passes: report.passes,
        tubeMinutesLogged: (existing.laserDetails?.tubeMinutesLogged || 0) + report.tubeMinutes,
        materialIdUsed: report.materialId,
        sheetsUsed: (existing.laserDetails?.sheetsUsed || 0) + report.sheetsUsed,
        scrapWastePercent: report.wastePercent,
        cuttingCompleted: Boolean(report.markCompleted),
        airPressureBar: report.airPressure,
        reportedWasteNote: report.notes,
      },
      technicalChecklist: {
        ...existing.technicalChecklist,
        dxfChecked: true,
        machineSetup: true,
        cutDone: Boolean(report.markCompleted),
      },
      auditTrail: [...(existing.auditTrail || []), audit].slice(-40),
      ...preserveOwnership(existing),
    };

    const nextOrders = workOrders.map((w) => (w.id === orderId ? updated : w));
    setWorkOrders(nextOrders);
    persistCollection('workOrders', nextOrders);
    if (report.materialId && report.sheetsUsed > 0) {
      await updateMaterialStock(report.materialId, -report.sheetsUsed);
    }
    if (report.tubeMinutes > 0) {
      logLaserMaintenanceMinutes(report.tubeMinutes, report.powerPercent || 70);
    }

    if (report.markCompleted) {
      const notifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const saldoText =
        existing.balanceDue > 0
          ? `Saldo pendiente: $${existing.balanceDue.toLocaleString('es-CO')} COP.`
          : 'Pedido 100% pagado.';
      const notif: WorkshopNotification = {
        id: notifId,
        type: 'orden_lista',
        negocioId: existing.negocioResponsable,
        orderId: existing.id,
        orderNumber: existing.orderNumber,
        orderTitle: existing.title.slice(0, 200),
        clientName: existing.clientName.slice(0, 150),
        triggeredByWorkerId: currentUser.id,
        triggeredByWorkerName: currentUser.name,
        message: `${existing.orderNumber} (${existing.clientName}) TERMINADO en Ruijie 1390 · Listo para entrega. ${saldoText}`.slice(
          0,
          300
        ),
        createdAtIso: nowIso,
        read: false,
        ...ownershipMeta(),
      };
      const nextNotifs = [notif, ...notifications];
      setNotifications(nextNotifs);
      persistCollection('notifications', nextNotifs);
      if (firebaseUser) {
        try {
          await setDoc(doc(db, 'notifications', notifId), stripUndefined(notif));
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `notifications/${notifId}`);
        }
      }
    }

    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'orders', orderId), stripUndefined(updated));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    }
    showToast(
      report.markCompleted
        ? `${existing.orderNumber} marcado TERMINADO · Mostrador notificado y stock descontado.`
        : `Reporte Ruijie ER-1390 guardado para ${existing.orderNumber}.`,
      'success'
    );
  };

  const attachSvgToOrder = async (
    orderId: string,
    svgPayload: {
      filename: string;
      svgContent: string;
      widthMm: number;
      heightMm: number;
    }
  ): Promise<boolean> => {
    const existing = workOrders.find((w) => w.id === orderId);
    if (!existing) return false;
    if (svgPayload.svgContent.length > 700_000) {
      showToast('El .SVG supera 700 KB. Reduce la cantidad de detalles o divídelo en 2 planos.', 'warning');
      return false;
    }

    const nowIso = new Date().toISOString();
    const widthCm = Number((svgPayload.widthMm / 10).toFixed(1));
    const heightCm = Number((svgPayload.heightMm / 10).toFixed(1));
    const audit: AuditEntry = {
      timestampIso: nowIso,
      userName: currentUser.name,
      field: 'Plano .SVG LightBurn',
      oldValue: existing.laserDetails?.attachedSvg?.filename || 'Sin archivo',
      newValue: `${svgPayload.filename} (${widthCm}×${heightCm} cm)`,
    };

    const updated: WorkOrder = {
      ...existing,
      laserDetails: {
        dxfFileReady: true,
        powerPercent: existing.laserDetails?.powerPercent ?? 70,
        speedMmS: existing.laserDetails?.speedMmS ?? 18,
        passes: existing.laserDetails?.passes ?? 1,
        tubeMinutesLogged: existing.laserDetails?.tubeMinutesLogged ?? 0,
        sheetsUsed: existing.laserDetails?.sheetsUsed ?? 0,
        scrapWastePercent: existing.laserDetails?.scrapWastePercent ?? 15,
        cuttingCompleted: existing.laserDetails?.cuttingCompleted ?? false,
        airPressureBar: existing.laserDetails?.airPressureBar ?? 2.5,
        ...existing.laserDetails,
        widthCm: existing.laserDetails?.widthCm || widthCm,
        heightCm: existing.laserDetails?.heightCm || heightCm,
        attachedSvg: {
          filename: svgPayload.filename,
          svgContent: svgPayload.svgContent,
          widthMm: svgPayload.widthMm,
          heightMm: svgPayload.heightMm,
          attachedAtIso: nowIso,
          attachedBy: currentUser.name,
        },
      },
      technicalChecklist: {
        ...existing.technicalChecklist,
        dxfChecked: true,
      },
      auditTrail: [...(existing.auditTrail || []), audit].slice(-40),
      ...preserveOwnership(existing),
    };

    const nextOrders = workOrders.map((w) => (w.id === orderId ? updated : w));
    setWorkOrders(nextOrders);
    persistCollection('workOrders', nextOrders);

    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'orders', orderId), stripUndefined(updated));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    }
    showToast(`.SVG "${svgPayload.filename}" adjuntado a ${existing.orderNumber}.`, 'success');
    return true;
  };

  const matchSjMaterialBySpec = (specTextRaw: string): Material | undefined => {
    const specText = (specTextRaw || '').toLowerCase();
    return (
      materials.find((m) => {
        if (m.negocioId !== 'sj_creative') return false;
        const n = m.name.toLowerCase();
        if (specText.includes('espejo') && specText.includes('plata')) return n.includes('espejo') && n.includes('plata');
        if (specText.includes('espejo') || specText.includes('dorado')) return n.includes('espejo') || n.includes('dorado');
        if (specText.includes('acril') || specText.includes('acrí')) return n.includes('acrílico') || n.includes('acrilico');
        if (specText.includes('cara blanca') || specText.includes('blanco')) return n.includes('cara blanca');
        if (specText.includes('9mm') || specText.includes('9 mm')) return n.includes('9 mm') || n.includes('9mm');
        if (specText.includes('5.5')) return n.includes('5.5');
        if (specText.includes('4mm') || specText.includes('4 mm')) return n.includes('4 mm') || n.includes('4mm');
        if (specText.includes('cartulin')) return n.includes('cartulin');
        if (specText.includes('adhesiv') || specText.includes('vinil')) return n.includes('adhesiv') || n.includes('vinil');
        return n.includes('mdf') && (n.includes('3 mm') || n.includes('3mm'));
      }) || materials.find((m) => m.negocioId === 'sj_creative')
    );
  };

  const assignOrderOffcutMetadata = async (
    orderId: string,
    offcutMeta: { offcutId: string; offcutLabel: string }
  ) => {
    const existing = workOrders.find((w) => w.id === orderId);
    if (!existing) return;
    const nowIso = new Date().toISOString();
    const updated: WorkOrder = {
      ...existing,
      laserDetails: {
        dxfFileReady: existing.laserDetails?.dxfFileReady ?? Boolean(existing.laserDetails?.attachedSvg),
        powerPercent: existing.laserDetails?.powerPercent ?? 70,
        speedMmS: existing.laserDetails?.speedMmS ?? 18,
        passes: existing.laserDetails?.passes ?? 1,
        tubeMinutesLogged: existing.laserDetails?.tubeMinutesLogged ?? 0,
        sheetsUsed: existing.laserDetails?.sheetsUsed ?? 0,
        scrapWastePercent: existing.laserDetails?.scrapWastePercent ?? 15,
        cuttingCompleted: existing.laserDetails?.cuttingCompleted ?? false,
        airPressureBar: existing.laserDetails?.airPressureBar ?? 2.5,
        ...existing.laserDetails,
        usedOffcutId: offcutMeta.offcutId,
        usedOffcutLabel: offcutMeta.offcutLabel,
      },
      technicalChecklist: {
        ...existing.technicalChecklist,
        materialReserved: true,
      },
      auditTrail: [
        ...(existing.auditTrail || []),
        {
          timestampIso: nowIso,
          userName: currentUser.name,
          field: 'Retal Asignado',
          oldValue: existing.laserDetails?.usedOffcutLabel || '-',
          newValue: offcutMeta.offcutLabel,
        },
      ].slice(-40),
      ...preserveOwnership(existing),
    };

    setWorkOrders((prev) => {
      const next = prev.map((w) => (w.id === orderId ? updated : w));
      persistCollection('workOrders', next);
      return next;
    });

    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'orders', orderId), stripUndefined(updated));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    }
  };

  const updateLaserBatchStatus = async (payload: {
    orderIds: string[];
    status: 'en_cola' | 'mecanizado';
    batchId?: string;
    batchLabel?: string;
  }) => {
    const targetIds = new Set(payload.orderIds);
    if (targetIds.size === 0) return;

    const nowIso = new Date().toISOString();
    const updatedOrdersMap = new Map<string, WorkOrder>();

    workOrders.forEach((existing) => {
      if (!targetIds.has(existing.id)) return;
      if (existing.status === 'listo_entrega' || existing.status === 'entregado') return;
      const updated: WorkOrder = {
        ...existing,
        status: payload.status,
        alertLabel:
          payload.status === 'mecanizado'
            ? 'EN MÁQUINA'
            : computeAlertLabel(existing.promiseDate, payload.status),
        laserDetails: {
          dxfFileReady: existing.laserDetails?.dxfFileReady ?? Boolean(existing.laserDetails?.attachedSvg),
          powerPercent: existing.laserDetails?.powerPercent ?? 70,
          speedMmS: existing.laserDetails?.speedMmS ?? 18,
          passes: existing.laserDetails?.passes ?? 1,
          tubeMinutesLogged: existing.laserDetails?.tubeMinutesLogged ?? 0,
          sheetsUsed: existing.laserDetails?.sheetsUsed ?? 0,
          scrapWastePercent: existing.laserDetails?.scrapWastePercent ?? 15,
          cuttingCompleted: existing.laserDetails?.cuttingCompleted ?? false,
          airPressureBar: existing.laserDetails?.airPressureBar ?? 2.5,
          ...existing.laserDetails,
          batchId: payload.batchId ?? existing.laserDetails?.batchId,
          batchLabel: payload.batchLabel ?? existing.laserDetails?.batchLabel,
        },
        auditTrail: [
          ...(existing.auditTrail || []),
          {
            timestampIso: nowIso,
            userName: currentUser.name,
            field: payload.batchLabel ? `Tanda (${payload.batchLabel})` : 'Estado Estación Láser',
            oldValue: existing.status,
            newValue: payload.status === 'mecanizado' ? 'En Máquina (Ruijie 1390)' : 'En Cola',
          },
        ].slice(-40),
        ...preserveOwnership(existing),
      };
      updatedOrdersMap.set(existing.id, updated);
    });

    if (updatedOrdersMap.size === 0) return;

    setWorkOrders((prev) => {
      const next = prev.map((w) => updatedOrdersMap.get(w.id) || w);
      persistCollection('workOrders', next);
      return next;
    });

    if (firebaseUser) {
      try {
        const batch = writeBatch(db);
        updatedOrdersMap.forEach((ord, oid) => {
          batch.set(doc(db, 'orders', oid), stripUndefined(ord));
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'orders/laser_batch_status');
      }
    }

    showToast(
      payload.status === 'mecanizado'
        ? `${updatedOrdersMap.size} ${updatedOrdersMap.size === 1 ? 'pedido pasado' : 'pedidos pasados'} a En Máquina${payload.batchLabel ? ` (${payload.batchLabel})` : ''}.`
        : `${updatedOrdersMap.size} ${updatedOrdersMap.size === 1 ? 'pedido devuelto' : 'pedidos devueltos'} a Cola.`,
      'info'
    );
  };

  const completeLaserBatchFromStation = async (payload: {
    items: Array<{
      orderId: string;
      areaCm2: number;
      tubeMinutes: number;
      avgPowerPct?: number;
      materialSpecs?: string;
      notes?: string;
    }>;
    batchLabel?: string;
    sharedOffcut?: {
      offcutId: string;
      offcutLabel: string;
      usedWidthMm: number;
      usedHeightMm: number;
    };
  }): Promise<{ completedCount: number; skippedCount: number }> => {
    const nowIso = new Date().toISOString();
    const todayIso = getColombiaDateIso();

    // Filtrar idempotentemente: jamás volver a descontar órdenes ya terminadas o con inventoryDeductedAt
    const eligibleItems = payload.items.filter((item) => {
      const existing = workOrders.find((w) => w.id === item.orderId);
      if (!existing) return false;
      if (
        existing.status === 'listo_entrega' ||
        existing.status === 'entregado' ||
        Boolean(existing.laserDetails?.inventoryDeductedAt) ||
        Boolean(existing.laserDetails?.cuttingCompleted)
      ) {
        return false;
      }
      return true;
    });

    const skippedCount = payload.items.length - eligibleItems.length;
    if (eligibleItems.length === 0) {
      showToast('Estos pedidos ya estaban marcados como terminados (sin doble descuento).', 'info');
      return { completedCount: 0, skippedCount };
    }

    let sharedOffcutConsumed = false;
    if (payload.sharedOffcut) {
      await assignOffcutToProduction({
        offcutId: payload.sharedOffcut.offcutId,
        usedWidthMm: payload.sharedOffcut.usedWidthMm,
        usedHeightMm: payload.sharedOffcut.usedHeightMm,
        contextLabel: payload.batchLabel || `Tanda (${eligibleItems.length} pedidos)`,
      });
      sharedOffcutConsumed = true;
    }

    const materialDeltaById = new Map<string, number>();
    const updatedOrdersMap = new Map<string, WorkOrder>();
    const newNotifications: WorkshopNotification[] = [];
    let totalAreaDeductedCm2 = 0;
    let totalMinutesLogged = 0;

    eligibleItems.forEach((item, idx) => {
      const existing = workOrders.find((w) => w.id === item.orderId);
      if (!existing) return;

      const hasOrderOffcut =
        sharedOffcutConsumed || Boolean(existing.laserDetails?.usedOffcutId);
      const effectiveAreaCm2 = hasOrderOffcut ? 0 : Math.max(0, Number(item.areaCm2) || 0);
      const matchedMat = matchSjMaterialBySpec(item.materialSpecs || existing.materialSpecs || '');

      let sheetsConsumed = 0;
      if (matchedMat && effectiveAreaCm2 > 0) {
        const sheetCm2 =
          matchedMat.sheetWidthMm > 0 && matchedMat.sheetHeightMm > 0
            ? (matchedMat.sheetWidthMm / 10) * (matchedMat.sheetHeightMm / 10)
            : 44000;
        sheetsConsumed = Math.max(0.01, Number((effectiveAreaCm2 / sheetCm2).toFixed(3)));
        materialDeltaById.set(
          matchedMat.id,
          Number(((materialDeltaById.get(matchedMat.id) || 0) + sheetsConsumed).toFixed(3))
        );
        totalAreaDeductedCm2 += effectiveAreaCm2;
      }

      const minutesLogged = Math.max(1, Number((item.tubeMinutes || 1).toFixed(1)));
      const avgPowerPct = item.avgPowerPct ?? existing.laserDetails?.powerPercent ?? 70;
      logLaserMaintenanceMinutes(minutesLogged, avgPowerPct);
      totalMinutesLogged += minutesLogged;

      const noteSegments = [
        existing.operatorNotes,
        item.notes,
        payload.batchLabel ? `Cortado en ${payload.batchLabel}` : undefined,
        sharedOffcutConsumed && payload.sharedOffcut
          ? `Retal compartido: ${payload.sharedOffcut.offcutLabel}`
          : undefined,
      ].filter(Boolean);

      const audit: AuditEntry = {
        timestampIso: nowIso,
        userName: currentUser.name,
        field: payload.batchLabel
          ? `Terminado en ${payload.batchLabel}`
          : 'Terminado en Estación Láser',
        oldValue: existing.status,
        newValue: `listo_entrega · ${
          hasOrderOffcut ? 'Retal usado (0 lámina)' : `${Math.round(effectiveAreaCm2)} cm²`
        } · ${minutesLogged} min tubo`,
      };

      const updated: WorkOrder = {
        ...existing,
        status: 'listo_entrega',
        alertLabel: 'LISTO',
        completedAt: todayIso,
        operatorNotes: noteSegments.join(' | ').slice(0, 500) || undefined,
        laserDetails: {
          ...existing.laserDetails,
          dxfFileReady: true,
          powerPercent: existing.laserDetails?.powerPercent ?? 70,
          speedMmS: existing.laserDetails?.speedMmS ?? 18,
          passes: existing.laserDetails?.passes ?? 1,
          scrapWastePercent: existing.laserDetails?.scrapWastePercent ?? 8,
          airPressureBar: existing.laserDetails?.airPressureBar ?? 2.5,
          tubeMinutesLogged: Number(
            ((existing.laserDetails?.tubeMinutesLogged || 0) + minutesLogged).toFixed(1)
          ),
          materialIdUsed: matchedMat?.id || existing.laserDetails?.materialIdUsed,
          sheetsUsed: Number(
            ((existing.laserDetails?.sheetsUsed || 0) + sheetsConsumed).toFixed(3)
          ),
          cuttingCompleted: true,
          inventoryDeductedAt: nowIso,
          usedOffcutId:
            existing.laserDetails?.usedOffcutId ||
            (sharedOffcutConsumed ? payload.sharedOffcut?.offcutId : undefined),
          usedOffcutLabel:
            existing.laserDetails?.usedOffcutLabel ||
            (sharedOffcutConsumed ? payload.sharedOffcut?.offcutLabel : undefined),
          batchLabel: payload.batchLabel || existing.laserDetails?.batchLabel,
        },
        technicalChecklist: {
          ...existing.technicalChecklist,
          dxfChecked: true,
          materialReserved: true,
          machineSetup: true,
          cutDone: true,
          finishCleaned: true,
        },
        auditTrail: [...(existing.auditTrail || []), audit].slice(-40),
        ...preserveOwnership(existing),
      };

      updatedOrdersMap.set(existing.id, updated);

      const notifId = `notif-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
      const saldoText =
        existing.balanceDue > 0
          ? `Saldo pendiente: $${existing.balanceDue.toLocaleString('es-CO')} COP.`
          : 'Pedido 100% pagado.';
      newNotifications.push({
        id: notifId,
        type: 'orden_lista',
        negocioId: existing.negocioResponsable,
        orderId: existing.id,
        orderNumber: existing.orderNumber,
        orderTitle: existing.title.slice(0, 200),
        clientName: existing.clientName.slice(0, 150),
        triggeredByWorkerId: currentUser.id,
        triggeredByWorkerName: currentUser.name,
        message: `${existing.orderNumber} (${existing.clientName}) TERMINADO${
          payload.batchLabel ? ` (${payload.batchLabel})` : ''
        } · Listo para recoger. ${saldoText}`.slice(0, 300),
        createdAtIso: nowIso,
        read: false,
        ...ownershipMeta(),
      });
    });

    // Actualizar órdenes, inventario y notificaciones en un solo paso atómico
    setWorkOrders((prev) => {
      const next = prev.map((w) => updatedOrdersMap.get(w.id) || w);
      persistCollection('workOrders', next);
      return next;
    });

    const updatedMaterialStockMap = new Map<string, number>();
    if (materialDeltaById.size > 0) {
      setMaterials((prev) => {
        const next = prev.map((m) => {
          const consumed = materialDeltaById.get(m.id);
          if (!consumed) return m;
          const nextQty = Math.max(0, Number((m.stockQty - consumed).toFixed(2)));
          updatedMaterialStockMap.set(m.id, nextQty);
          return { ...m, stockQty: nextQty };
        });
        persistCollection('materials', next);
        return next;
      });
    }

    setNotifications((prev) => {
      const next = [...newNotifications, ...prev];
      persistCollection('notifications', next);
      return next;
    });

    if (firebaseUser) {
      try {
        const batch = writeBatch(db);
        updatedOrdersMap.forEach((ord, oid) => {
          batch.set(doc(db, 'orders', oid), stripUndefined(ord));
        });
        newNotifications.forEach((notif) => {
          batch.set(doc(db, 'notifications', notif.id), stripUndefined(notif));
        });
        materialDeltaById.forEach((consumed, matId) => {
          const mat = materials.find((m) => m.id === matId);
          if (mat) {
            const nextQty =
              updatedMaterialStockMap.get(matId) ??
              Math.max(0, Number((mat.stockQty - consumed).toFixed(2)));
            batch.update(doc(db, 'materials', matId), { stockQty: nextQty });
          }
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'orders/laser_batch_complete');
      }
    }

    if (eligibleItems.length === 1) {
      const onlyOrder = updatedOrdersMap.values().next().value as WorkOrder | undefined;
      showToast(
        `¡${onlyOrder?.orderNumber || 'Pedido'} TERMINADO! Mostrador notificado · ${
          totalAreaDeductedCm2 > 0
            ? `-${Math.round(totalAreaDeductedCm2)} cm² descontados`
            : 'Sin descuento de lámina (retal)'
        } · +${Number(totalMinutesLogged.toFixed(1))} min al tubo Ruijie.`,
        'success'
      );
    } else {
      showToast(
        `¡${payload.batchLabel || 'Tanda'} terminada (${eligibleItems.length} pedidos)! Mostrador notificado · +${Number(
          totalMinutesLogged.toFixed(1)
        )} min al tubo Ruijie.`,
        'success'
      );
    }

    return { completedCount: eligibleItems.length, skippedCount };
  };

  const completeLaserOrderFromStation = async (
    orderId: string,
    payload: {
      areaCm2: number;
      tubeMinutes: number;
      avgPowerPct?: number;
      materialSpecs?: string;
      notes?: string;
    }
  ) => {
    await completeLaserBatchFromStation({
      items: [
        {
          orderId,
          areaCm2: payload.areaCm2,
          tubeMinutes: payload.tubeMinutes,
          avgPowerPct: payload.avgPowerPct,
          materialSpecs: payload.materialSpecs,
          notes: payload.notes,
        },
      ],
    });
  };

  const reportCarpentryExecution = async (
    orderId: string,
    report: { hoursLogged: number; notes: string; markCompleted?: boolean }
  ) => {
    const existing = workOrders.find((w) => w.id === orderId);
    if (!existing) return;

    const isAuxiliarProfile = workstationProfile === 'auxiliar_carpinteria';
    const nextStatus: WorkOrderStatus = report.markCompleted
      ? isAuxiliarProfile
        ? 'acabados'
        : 'listo_entrega'
      : 'carpinteria_ensamble';
    const nowIso = new Date().toISOString();
    const audit: AuditEntry = {
      timestampIso: nowIso,
      userName: currentUser.name,
      field: 'Reporte Carpintería',
      oldValue: existing.status,
      newValue: `+${report.hoursLogged}h taller · ${
        report.markCompleted
          ? isAuxiliarProfile
            ? 'Listo para revisión del Dueño'
            : 'Listo para entrega'
          : 'En proceso'
      }`,
    };

    const currentHours = existing.carpentryDespiece?.actualLaborHours || 0;
    const updatedDespiece: CarpentryDespiece | undefined = existing.carpentryDespiece
      ? {
          ...existing.carpentryDespiece,
          actualLaborHours: currentHours + report.hoursLogged,
        }
      : undefined;

    const updated: WorkOrder = {
      ...existing,
      status: nextStatus,
      alertLabel: computeAlertLabel(existing.promiseDate, nextStatus),
      operatorNotes: report.notes || existing.operatorNotes,
      carpentryDespiece: updatedDespiece,
      technicalChecklist: {
        ...existing.technicalChecklist,
        cutDone: true,
        finishCleaned: Boolean(report.markCompleted),
      },
      auditTrail: [...(existing.auditTrail || []), audit].slice(-40),
      ...preserveOwnership(existing),
    };

    const nextOrders = workOrders.map((w) => (w.id === orderId ? updated : w));
    setWorkOrders(nextOrders);
    persistCollection('workOrders', nextOrders);

    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'orders', orderId), stripUndefined(updated));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    }
    showToast(`Horas y avance registrados en ${existing.orderNumber}.`, 'success');
  };

  const deleteWorkOrder = async (id: string) => {
    const existing = workOrders.find((w) => w.id === id);
    if (!existing) return;
    const allowedToDelete =
      workstationProfile === 'admin_tecnico' || workstationProfile === 'dueno';
    if (!allowedToDelete) {
      showToast('No tienes permiso para eliminar órdenes.', 'warning');
      return;
    }
    const restoredUnits = await restoreVitrinaStockForOrder(existing);
    const nextOrders = workOrders.filter((w) => w.id !== id);
    setWorkOrders(nextOrders);
    persistCollection('workOrders', nextOrders);
    if (!firebaseUser) {
      showToast(
        restoredUnits > 0
          ? `Orden eliminada y ${restoredUnits} und devueltas al stock de Vitrina.`
          : 'Orden eliminada.',
        'info'
      );
      return;
    }
    try {
      await deleteDoc(doc(db, 'orders', id));
      showToast(
        restoredUnits > 0
          ? `Orden eliminada y ${restoredUnits} und devueltas al stock de Vitrina.`
          : 'Orden eliminada.',
        'info'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `orders/${id}`);
    }
  };

  // Helper: compute late minutes against expectedStartTime (e.g. '08:00') in America/Bogota
  const computeLateness = (clockInDate: Date, expectedStartTime = '08:00') => {
    const [expH, expM] = expectedStartTime.split(':').map((n) => parseInt(n, 10));
    const [actH, actM] = getColombiaTimeHHMM(clockInDate).split(':').map((n) => parseInt(n, 10));
    const expectedMins = (Number.isNaN(expH) ? 8 : expH) * 60 + (Number.isNaN(expM) ? 0 : expM);
    const actualMins = (Number.isNaN(actH) ? 0 : actH) * 60 + (Number.isNaN(actM) ? 0 : actM);
    const diffMin = actualMins - expectedMins;
    const lateMinutes = diffMin > 5 ? Math.min(600, diffMin) : 0; // 5 min tolerance
    return {
      lateMinutes,
      punctuality: (lateMinutes > 0 ? 'retardo' : 'a_tiempo') as 'a_tiempo' | 'retardo',
    };
  };

  // Attendance ("Marcar Tarjeta")
  const clockIn = async (staffId: string, sede: 'almacen_sj' | 'taller_artesano', note?: string) => {
    const isSelfOnly =
      workstationProfile === 'mostrador' ||
      workstationProfile === 'operador_laser' ||
      workstationProfile === 'auxiliar_carpinteria';
    const allowedSelfId = quickSession?.staffId || currentStaffId;
    if (isSelfOnly && staffId !== allowedSelfId) {
      showToast('Solo puedes registrar tu propia entrada desde esta estación.', 'error');
      return;
    }
    const member = staffMembers.find((s) => s.id === staffId);
    if (!member) return;
    const now = new Date();
    const date = getColombiaDateIso(now);
    const id = `att-${staffId}-${Date.now()}`;
    const { lateMinutes, punctuality } = computeLateness(now, member.expectedStartTime || '08:00');
    const record: AttendanceRecord = {
      id,
      staffId: member.id,
      staffName: member.name,
      documentId: member.documentId,
      date,
      clockInIso: now.toISOString(),
      status: 'activo',
      breaks: [],
      totalBreakMinutes: 0,
      lateMinutes,
      punctuality,
      source: 'desktop_hr',
      netHours: 0,
      sede,
      note: note || '',
      ...ownershipMeta(),
    };
    const nextAtt = [record, ...attendanceRecords];
    setAttendanceRecords(nextAtt);
    persistCollection('attendanceRecords', nextAtt);
    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'attendance', id), stripUndefined(record));
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `attendance/${id}`);
      }
    }
    showToast(`Entrada marcada para ${member.name} (${now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}).`, 'success');
  };

  const clockOut = async (recordId: string, note?: string) => {
    const rec = attendanceRecords.find((a) => a.id === recordId);
    if (!rec) return;
    const isSelfOnly =
      workstationProfile === 'mostrador' ||
      workstationProfile === 'operador_laser' ||
      workstationProfile === 'auxiliar_carpinteria';
    const allowedSelfId = quickSession?.staffId || currentStaffId;
    if (isSelfOnly && rec.staffId !== allowedSelfId) {
      showToast('Solo puedes registrar tu propia salida desde esta estación.', 'error');
      return;
    }
    const now = new Date();
    const todayIso = getColombiaDateIso(now);
    const startMs = new Date(rec.clockInIso).getTime();
    const breakMins = rec.totalBreakMinutes || 0;
    const rawElapsedHours = Math.max(0, (now.getTime() - startMs) / 3600000);
    const isForgottenShift = rec.date < todayIso || rawElapsedHours > 14;

    const workedMs = Math.max(0, now.getTime() - startMs - breakMins * 60000);
    const netHours = isForgottenShift
      ? 0
      : Math.min(14, Math.max(0.05, Number((workedMs / 3600000).toFixed(2))));
    const nextStatus: AttendanceRecord['status'] = isForgottenShift
      ? 'pendiente_revision'
      : 'cerrado';
    const nextNote = isForgottenShift
      ? `Salida sin registrar — Pendiente revisión Dueño${note ? ` (${note})` : ''}`.slice(0, 300)
      : (note !== undefined ? note : rec.note || '').slice(0, 300);

    const nextAtt = attendanceRecords.map((a) =>
      a.id === recordId
        ? { ...a, clockOutIso: now.toISOString(), status: nextStatus, netHours, note: nextNote }
        : a
    );
    setAttendanceRecords(nextAtt);
    persistCollection('attendanceRecords', nextAtt);
    if (firebaseUser) {
      try {
        await updateDoc(doc(db, 'attendance', recordId), {
          clockOutIso: now.toISOString(),
          status: nextStatus,
          netHours,
          note: nextNote,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `attendance/${recordId}`);
      }
    }
    if (isForgottenShift) {
      showToast(
        `Turno anterior de ${rec.staffName} cerrado como "Salida sin registrar — Pendiente revisión Dueño". Ya puedes marcar entrada hoy.`,
        'warning'
      );
    } else {
      showToast(`Salida marcada para ${rec.staffName} · ${netHours} h registradas.`, 'success');
    }
  };

  // === MOBILE WORKER PWA FLOW (Cédula + PIN, Shift, Task Timers, Notifications) ===

  const operationalOrders = useMemo<OperationalWorkOrder[]>(() => {
    return workOrders.map((o) => {
      const {
        totalAmount: _t,
        depositPaid: _d,
        balanceDue: _b,
        paymentRecords: _p,
        quoteId: _q,
        internalTransferRateCop: _ic,
        ...safe
      } = o;
      return safe;
    });
  }, [workOrders]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  // Keep mobileSession shiftStatus synced if attendance doc changes remotely
  useEffect(() => {
    if (!mobileSession) return;
    const rec = attendanceRecords.find((a) => a.id === mobileSession.attendanceId);
    if (!rec) return;
    if (rec.status === 'cerrado' || rec.clockOutIso) {
      setMobileSession(null);
      try {
        localStorage.removeItem('sj_worker_mobile_session');
      } catch {}
      return;
    }
    const nextStatus = rec.status === 'en_almuerzo' ? 'en_almuerzo' : 'activo';
    if (nextStatus !== mobileSession.shiftStatus) {
      const updated = { ...mobileSession, shiftStatus: nextStatus as 'activo' | 'en_almuerzo' };
      setMobileSession(updated);
      try {
        localStorage.setItem('sj_worker_mobile_session', JSON.stringify(updated));
      } catch {}
    }
  }, [attendanceRecords, mobileSession]);

  const loginMobileWorker = async (
    documentId: string,
    pinCode: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanDoc = documentId.replace(/\D/g, '').trim();
    const cleanPin = pinCode.trim();
    if (!cleanDoc) return { ok: false, error: 'Ingresa tu número de documento (cédula).' };
    if (cleanPin.length !== 4) return { ok: false, error: 'El PIN debe tener 4 dígitos.' };

    const worker = staffMembers.find(
      (s) => s.active && (s.documentId || '').replace(/\D/g, '') === cleanDoc
    );
    if (!worker) {
      return { ok: false, error: 'Documento no encontrado o colaborador inactivo.' };
    }
    if (worker.pinCode !== cleanPin) {
      return { ok: false, error: 'PIN incorrecto. Verifica tus 4 dígitos.' };
    }

    const now = new Date();
    const todayStr = getColombiaDateIso(now);
    const sede: 'almacen_sj' | 'taller_artesano' =
      worker.location.includes('SJ') || worker.businessScope === 'sj_creative'
        ? 'almacen_sj'
        : 'taller_artesano';

    // Reuse existing open shift today if already clocked in
    let existingOpen = attendanceRecords.find(
      (r) => r.staffId === worker.id && r.date === todayStr && !r.clockOutIso && r.status !== 'cerrado'
    );

    let attendanceId = existingOpen?.id || `att-${worker.id}-${Date.now()}`;
    let shiftStatus: 'activo' | 'en_almuerzo' =
      existingOpen?.status === 'en_almuerzo' ? 'en_almuerzo' : 'activo';

    if (!existingOpen) {
      const { lateMinutes, punctuality } = computeLateness(now, worker.expectedStartTime || '08:00');
      const newRecord: AttendanceRecord = {
        id: attendanceId,
        staffId: worker.id,
        staffName: worker.name,
        documentId: worker.documentId || cleanDoc,
        date: todayStr,
        clockInIso: now.toISOString(),
        status: 'activo',
        breaks: [],
        totalBreakMinutes: 0,
        lateMinutes,
        punctuality,
        source: 'mobile_pwa',
        netHours: 0,
        sede,
        note: 'Ingreso turno móvil PWA',
        ...ownershipMeta(),
      };
      if (firebaseUser) {
        try {
          await setDoc(doc(db, 'attendance', attendanceId), stripUndefined(newRecord));
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `attendance/${attendanceId}`);
        }
      } else {
        setAttendanceRecords((prev) => [newRecord, ...prev]);
      }
      showToast(
        `Turno iniciado · ${worker.name} (${now.toLocaleTimeString('es-CO', {
          hour: '2-digit',
          minute: '2-digit',
        })}${lateMinutes > 0 ? ` · +${lateMinutes}m retardo` : ' · A tiempo'})`,
        'success'
      );
    } else {
      showToast(`Turno retomado · Bienvenido ${worker.name}`, 'info');
    }

    const session: WorkerMobileSession = {
      staffId: worker.id,
      staffName: worker.name,
      documentId: worker.documentId || cleanDoc,
      roleTitle: worker.roleTitle,
      businessScope: worker.businessScope,
      sede,
      attendanceId,
      shiftStatus,
      loggedInAtIso: now.toISOString(),
    };
    setMobileSession(session);
    try {
      localStorage.setItem('sj_worker_mobile_session', JSON.stringify(session));
    } catch {}
    return { ok: true };
  };

  const pauseOrderTask = async (orderId: string, reason: TaskPauseReason, note?: string) => {
    const existing = workOrders.find((w) => w.id === orderId);
    if (!existing) return;

    const actorId = mobileSession?.staffId || currentUser.id;
    const actorName = mobileSession?.staffName || currentUser.name;
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();

    const prevTracking: TaskExecutionTracking = existing.taskTracking || {
      state: 'pendiente',
      totalWorkedSeconds: 0,
      sessions: [],
    };

    let addedSec = 0;
    const nextSessions: TaskWorkSession[] = prevTracking.sessions.map((s) => {
      if (!s.endedAtIso) {
        const dur = Math.max(1, Math.round((nowMs - new Date(s.startedAtIso).getTime()) / 1000));
        addedSec += dur;
        return {
          ...s,
          endedAtIso: nowIso,
          durationSeconds: dur,
          pauseReason: reason,
          pauseNote: note?.trim() || undefined,
        };
      }
      return s;
    });

    const nextTracking: TaskExecutionTracking = stripUndefined({
      ...prevTracking,
      state: 'pausada',
      activeSessionStartedAtIso: undefined,
      activeWorkerId: undefined,
      activeWorkerName: undefined,
      totalWorkedSeconds: (prevTracking.totalWorkedSeconds || 0) + addedSec,
      lastPauseReason: reason,
      lastPauseNote: note?.trim() || undefined,
      sessions: nextSessions.slice(-25),
    });

    const nextStatus: WorkOrderStatus =
      reason === 'falta_material' ? 'esperando_material' : existing.status;

    const reasonLabels: Record<TaskPauseReason, string> = {
      falta_material: 'Falta de material',
      esperando_cliente: 'Esperando confirmación cliente',
      mantenimiento: 'Mantenimiento / ajuste máquina',
      almuerzo: 'Salida a almuerzo',
      otro: 'Pausa momentánea',
    };

    const audit: AuditEntry = {
      timestampIso: nowIso,
      userName: actorName,
      field: 'Tarea Pausada',
      oldValue: existing.status,
      newValue: `${reasonLabels[reason]}${note?.trim() ? ` · ${note.trim()}` : ''}`,
    };

    const updated: WorkOrder = {
      ...existing,
      status: nextStatus,
      alertLabel: computeAlertLabel(existing.promiseDate, nextStatus),
      operatorNotes: note?.trim()
        ? `${existing.operatorNotes ? `${existing.operatorNotes} | ` : ''}[Pausa ${actorName}]: ${note.trim()}`.slice(0, 500)
        : existing.operatorNotes,
      taskTracking: nextTracking,
      auditTrail: [...(existing.auditTrail || []), audit].slice(-40),
      ...preserveOwnership(existing),
    };

    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'orders', orderId), stripUndefined(updated));
        if (reason === 'falta_material') {
          const notifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const notif: WorkshopNotification = {
            id: notifId,
            type: 'falta_material',
            negocioId: existing.negocioResponsable,
            orderId: existing.id,
            orderNumber: existing.orderNumber,
            orderTitle: existing.title.slice(0, 200),
            clientName: existing.clientName.slice(0, 150),
            triggeredByWorkerId: actorId,
            triggeredByWorkerName: actorName,
            message: `${actorName} pausó ${existing.orderNumber} por falta de material${note?.trim() ? `: ${note.trim()}` : ''}.`.slice(0, 300),
            createdAtIso: nowIso,
            read: false,
            ...ownershipMeta(),
          };
          await setDoc(doc(db, 'notifications', notifId), stripUndefined(notif));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    } else {
      setWorkOrders((prev) => prev.map((w) => (w.id === orderId ? updated : w)));
    }
    showToast(
      reason === 'falta_material'
        ? `${existing.orderNumber} pausada · Mostrador notificado por falta de material.`
        : `${existing.orderNumber} pausada (${reasonLabels[reason]}).`,
      reason === 'falta_material' ? 'warning' : 'info'
    );
  };

  const startOrderTask = async (orderId: string) => {
    const existing = workOrders.find((w) => w.id === orderId);
    if (!existing) return;

    const actorId = mobileSession?.staffId || currentUser.id;
    const actorName = mobileSession?.staffName || currentUser.name;
    const nowIso = new Date().toISOString();

    // Pause any other order currently running by the same worker
    const otherRunning = workOrders.filter(
      (w) =>
        w.id !== orderId &&
        w.taskTracking?.state === 'en_proceso' &&
        w.taskTracking?.activeWorkerId === actorId
    );
    for (const runningOrder of otherRunning) {
      await pauseOrderTask(runningOrder.id, 'otro', `Cambio automático a ${existing.orderNumber}`);
    }

    const prevTracking: TaskExecutionTracking = existing.taskTracking || {
      state: 'pendiente',
      totalWorkedSeconds: 0,
      sessions: [],
    };

    const newSession: TaskWorkSession = {
      id: `sess-${Date.now()}`,
      workerId: actorId,
      workerName: actorName,
      startedAtIso: nowIso,
      durationSeconds: 0,
    };

    const nextTracking: TaskExecutionTracking = {
      ...prevTracking,
      state: 'en_proceso',
      activeSessionStartedAtIso: nowIso,
      activeWorkerId: actorId,
      activeWorkerName: actorName,
      sessions: [...(prevTracking.sessions || []), newSession].slice(-25),
    };

    const nextStatus: WorkOrderStatus =
      existing.negocioResponsable === 'sj_creative' ? 'mecanizado' : 'carpinteria_ensamble';

    const audit: AuditEntry = {
      timestampIso: nowIso,
      userName: actorName,
      field: 'Tarea Iniciada',
      oldValue: existing.status,
      newValue: `En proceso (${actorName})`,
    };

    const updated: WorkOrder = {
      ...existing,
      status: nextStatus,
      alertLabel: computeAlertLabel(existing.promiseDate, nextStatus),
      assignedWorkerId: existing.assignedWorkerId || actorId,
      assignedWorkerName: existing.assignedWorkerName || actorName,
      taskTracking: nextTracking,
      auditTrail: [...(existing.auditTrail || []), audit].slice(-40),
      ...preserveOwnership(existing),
    };

    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'orders', orderId), stripUndefined(updated));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    } else {
      setWorkOrders((prev) => prev.map((w) => (w.id === orderId ? updated : w)));
    }
    showToast(`Cronómetro iniciado en ${existing.orderNumber}.`, 'success');
  };

  const completeOrderTask = async (orderId: string) => {
    const existing = workOrders.find((w) => w.id === orderId);
    if (!existing) return;

    const actorId = mobileSession?.staffId || currentUser.id;
    const actorName = mobileSession?.staffName || currentUser.name;
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();

    const prevTracking: TaskExecutionTracking = existing.taskTracking || {
      state: 'pendiente',
      totalWorkedSeconds: 0,
      sessions: [],
    };

    let addedSec = 0;
    const nextSessions: TaskWorkSession[] = prevTracking.sessions.map((s) => {
      if (!s.endedAtIso) {
        const dur = Math.max(1, Math.round((nowMs - new Date(s.startedAtIso).getTime()) / 1000));
        addedSec += dur;
        return { ...s, endedAtIso: nowIso, durationSeconds: dur };
      }
      return s;
    });

    const totalSec = (prevTracking.totalWorkedSeconds || 0) + addedSec;
    const nextTracking: TaskExecutionTracking = stripUndefined({
      ...prevTracking,
      state: 'terminada',
      activeSessionStartedAtIso: undefined,
      activeWorkerId: undefined,
      activeWorkerName: undefined,
      totalWorkedSeconds: totalSec,
      completedAtIso: nowIso,
      completedByWorkerId: actorId,
      completedByWorkerName: actorName,
      sessions: nextSessions.slice(-25),
    });

    const audit: AuditEntry = {
      timestampIso: nowIso,
      userName: actorName,
      field: 'Tarea Terminada',
      oldValue: existing.status,
      newValue: `Listo para entrega · ${Math.max(1, Math.round(totalSec / 60))} min reales`,
    };

    const updated: WorkOrder = {
      ...existing,
      status: 'listo_entrega',
      alertLabel: 'LISTO',
      completedAt: getColombiaDateIso(),
      assignedWorkerId: existing.assignedWorkerId || actorId,
      assignedWorkerName: existing.assignedWorkerName || actorName,
      taskTracking: nextTracking,
      technicalChecklist: {
        ...existing.technicalChecklist,
        cutDone: true,
        finishCleaned: true,
      },
      auditTrail: [...(existing.auditTrail || []), audit].slice(-40),
      ...preserveOwnership(existing),
    };

    const notifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const notif: WorkshopNotification = {
      id: notifId,
      type: 'orden_lista',
      negocioId: existing.negocioResponsable,
      orderId: existing.id,
      orderNumber: existing.orderNumber,
      orderTitle: existing.title.slice(0, 200),
      clientName: existing.clientName.slice(0, 150),
      triggeredByWorkerId: actorId,
      triggeredByWorkerName: actorName,
      message: `${actorName} terminó ${existing.orderNumber} (${existing.clientName}). Producto listo para entrega en mostrador.`.slice(0, 300),
      createdAtIso: nowIso,
      read: false,
      ...ownershipMeta(),
    };

    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'orders', orderId), stripUndefined(updated));
        await setDoc(doc(db, 'notifications', notifId), stripUndefined(notif));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    } else {
      setWorkOrders((prev) => prev.map((w) => (w.id === orderId ? updated : w)));
      setNotifications((prev) => [notif, ...prev]);
    }
    showToast(`${existing.orderNumber} terminada · Mostrador notificado para entrega.`, 'success');
  };

  const toggleLunchBreak = async () => {
    if (!mobileSession) return;
    const rec = attendanceRecords.find((a) => a.id === mobileSession.attendanceId);
    const now = new Date();
    const nowIso = now.toISOString();
    const prevBreaks: AttendanceBreak[] = rec?.breaks || [];

    if (mobileSession.shiftStatus === 'activo') {
      // Pause any active task before going to lunch
      const running = workOrders.filter(
        (w) =>
          w.taskTracking?.state === 'en_proceso' &&
          w.taskTracking?.activeWorkerId === mobileSession.staffId
      );
      for (const order of running) {
        await pauseOrderTask(order.id, 'almuerzo', 'Salida a almuerzo');
      }

      const nextBreaks: AttendanceBreak[] = [
        ...prevBreaks,
        { id: `brk-${Date.now()}`, type: 'almuerzo' as const, startIso: nowIso, minutes: 0 },
      ].slice(-10);

      if (firebaseUser && rec) {
        try {
          await updateDoc(doc(db, 'attendance', rec.id), {
            status: 'en_almuerzo',
            breaks: nextBreaks,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `attendance/${rec.id}`);
        }
      }
      const nextSession: WorkerMobileSession = { ...mobileSession, shiftStatus: 'en_almuerzo' };
      setMobileSession(nextSession);
      try {
        localStorage.setItem('sj_worker_mobile_session', JSON.stringify(nextSession));
      } catch {}
      showToast('Salida a almuerzo registrada. Tus tareas activas quedaron pausadas.', 'info');
    } else {
      let totalBreakMinutes = rec?.totalBreakMinutes || 0;
      const nextBreaks: AttendanceBreak[] = prevBreaks.map((b) => {
        if (!b.endIso) {
          const mins = Math.max(1, Math.round((now.getTime() - new Date(b.startIso).getTime()) / 60000));
          totalBreakMinutes += mins;
          return { ...b, endIso: nowIso, minutes: mins };
        }
        return b;
      });
      totalBreakMinutes = Math.min(600, totalBreakMinutes);

      if (firebaseUser && rec) {
        try {
          await updateDoc(doc(db, 'attendance', rec.id), {
            status: 'activo',
            breaks: nextBreaks,
            totalBreakMinutes,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `attendance/${rec.id}`);
        }
      }
      const nextSession: WorkerMobileSession = { ...mobileSession, shiftStatus: 'activo' };
      setMobileSession(nextSession);
      try {
        localStorage.setItem('sj_worker_mobile_session', JSON.stringify(nextSession));
      } catch {}
      showToast('Regreso de almuerzo registrado. Turno activo nuevamente.', 'success');
    }
  };

  const endMobileShift = async () => {
    if (!mobileSession) return;
    const now = new Date();
    const nowIso = now.toISOString();

    // Pause any running task before closing shift
    const running = workOrders.filter(
      (w) =>
        w.taskTracking?.state === 'en_proceso' &&
        w.taskTracking?.activeWorkerId === mobileSession.staffId
    );
    for (const order of running) {
      await pauseOrderTask(order.id, 'otro', 'Cierre de turno laboral');
    }

    const rec = attendanceRecords.find((a) => a.id === mobileSession.attendanceId);
    if (rec) {
      let totalBreakMinutes = rec.totalBreakMinutes || 0;
      const nextBreaks: AttendanceBreak[] = (rec.breaks || []).map((b) => {
        if (!b.endIso) {
          const mins = Math.max(1, Math.round((now.getTime() - new Date(b.startIso).getTime()) / 60000));
          totalBreakMinutes += mins;
          return { ...b, endIso: nowIso, minutes: mins };
        }
        return b;
      });
      totalBreakMinutes = Math.min(600, totalBreakMinutes);
      const elapsedMs = Math.max(0, now.getTime() - new Date(rec.clockInIso).getTime() - totalBreakMinutes * 60000);
      const netHours = Math.min(24, Math.max(0.05, Number((elapsedMs / 3600000).toFixed(2))));

      if (firebaseUser) {
        try {
          await updateDoc(doc(db, 'attendance', rec.id), {
            clockOutIso: nowIso,
            status: 'cerrado',
            breaks: nextBreaks,
            totalBreakMinutes,
            netHours,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `attendance/${rec.id}`);
        }
      }
      showToast(`Turno finalizado · ${netHours.toFixed(2)} h netas registradas.`, 'success');
    }

    setMobileSession(null);
    try {
      localStorage.removeItem('sj_worker_mobile_session');
    } catch {}
  };

  const markNotificationRead = async (id: string) => {
    const nextNotifs = notifications.map((n) => (n.id === id ? { ...n, read: true } : n));
    setNotifications(nextNotifs);
    persistCollection('notifications', nextNotifs);
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  };

  const markAllNotificationsRead = async () => {
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    const nextNotifs = notifications.map((n) => ({ ...n, read: true }));
    setNotifications(nextNotifs);
    persistCollection('notifications', nextNotifs);
    if (!firebaseUser) return;
    try {
      const batch = writeBatch(db);
      unread.forEach((n) => {
        batch.update(doc(db, 'notifications', n.id), { read: true });
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications/mark_all');
    }
  };

  // Dual Ledger Transactions & Unified Supplier Purchases (con guardas RBAC)
  const addTransaction = async (tx: Omit<FinancialTransaction, 'id' | 'registeredBy'>) => {
    if (!Number.isFinite(tx.amount) || tx.amount <= 0) {
      showToast('El monto debe ser un número válido mayor a $0.', 'error');
      return;
    }
    if (workstationProfile === 'operador_laser' || workstationProfile === 'auxiliar_carpinteria') {
      showToast('Tu perfil no tiene permiso para registrar movimientos de caja.', 'warning');
      return;
    }
    if (
      workstationProfile === 'mostrador' &&
      (tx.ledger !== 'sj_creative' || tx.type !== 'ingreso_venta')
    ) {
      showToast('Mostrador solo puede registrar ingresos/abonos de Caja SJ.', 'warning');
      return;
    }

    const id = `tx-${Date.now()}`;
    const scope: OwnershipScope = tx.ledger === 'nomina_consolidada' ? 'gerencia' : tx.ledger;
    const full: FinancialTransaction = {
      ...tx,
      id,
      registeredBy: currentUser.name,
      ...ownershipMetaForScope(scope),
    };
    const txSizeCheck = assertFirestorePayloadUnderLimit(full, 'el movimiento de caja');
    if (!txSizeCheck.ok) {
      showToast(txSizeCheck.message, 'error');
      return;
    }
    const nextTxs = [full, ...transactions];
    setTransactions(nextTxs);
    persistCollection('transactions', nextTxs);
    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'transactions', id), stripUndefined(full));
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `transactions/${id}`);
      }
    }
    showToast(
      tx.paymentStatus === 'pendiente_pago'
        ? 'Factura pendiente registrada (sin descontar de la caja de hoy).'
        : tx.isReceipt
          ? 'Recibo guardado y archivado en Caja.'
          : 'Movimiento registrado en el libro contable.',
      'success'
    );
  };

  const markTransactionPaid = async (id: string) => {
    const existing = transactions.find((t) => t.id === id);
    if (!existing) return;
    if (workstationProfile !== 'dueno' && workstationProfile !== 'admin_tecnico') {
      showToast('Solo Gerencia o Admin puede marcar facturas pendientes como pagadas.', 'warning');
      return;
    }
    const updated: FinancialTransaction = {
      ...existing,
      paymentStatus: 'pagado',
      date: getColombiaDateIso(),
      registeredAtTime: getColombiaTimeHHMM(),
      ...preserveOwnership(existing),
    };
    const nextTxs = transactions.map((t) => (t.id === id ? updated : t));
    setTransactions(nextTxs);
    persistCollection('transactions', nextTxs);
    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'transactions', id), stripUndefined(updated));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `transactions/${id}`);
      }
    }
    showToast('Factura marcada como pagada hoy y reflejada en el libro contable.', 'success');
  };

  const deleteTransaction = async (id: string) => {
    const existing = transactions.find((t) => t.id === id);
    if (!existing) return;
    const allowed =
      workstationProfile === 'admin_tecnico' || workstationProfile === 'dueno';
    if (!allowed) {
      showToast('No tienes permiso para eliminar registros de esta caja (auditoría protegida).', 'warning');
      return;
    }
    const nextTxs = transactions.filter((t) => t.id !== id);
    setTransactions(nextTxs);
    persistCollection('transactions', nextTxs);
    if (firebaseUser) {
      try {
        await deleteDoc(doc(db, 'transactions', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `transactions/${id}`);
      }
    }
    showToast('Registro eliminado de Caja.', 'info');
  };

  const registerUnifiedPurchase = async (purchase: Omit<SupplierPurchase, 'id' | 'registeredBy'>) => {
    const id = `pur-${Date.now()}`;
    const full: SupplierPurchase = {
      ...purchase,
      id,
      registeredBy: currentUser.name,
      ...ownershipMetaForScope('gerencia'),
    };
    const nextPurchases = [full, ...purchases];
    setPurchases(nextPurchases);
    persistCollection('purchases', nextPurchases);

    const totalsByBusiness: Record<NegocioId, number> = { sj_creative: 0, el_artesano: 0 };
    const stockDeltas = new Map<string, number>();
    for (const item of purchase.items) {
      totalsByBusiness[item.destinoNegocio] += item.subtotal;
      stockDeltas.set(item.materialId, (stockDeltas.get(item.materialId) || 0) + item.quantity);
    }

    const nextMaterials = materials.map((m) => {
      const delta = stockDeltas.get(m.id);
      if (!delta) return m;
      return { ...m, stockQty: Math.max(0, Number((m.stockQty + delta).toFixed(2))) };
    });
    setMaterials(nextMaterials);
    persistCollection('materials', nextMaterials);

    const generatedTxs: FinancialTransaction[] = [];
    for (const neg of ['sj_creative', 'el_artesano'] as NegocioId[]) {
      if (totalsByBusiness[neg] > 0) {
        const txId = `tx-${Date.now()}-${neg}`;
        generatedTxs.push({
          id: txId,
          date: purchase.date,
          type: 'compra_proveedor',
          ledger: neg,
          category: 'Compra de Materia Prima',
          amount: totalsByBusiness[neg],
          paymentMethod: 'transferencia',
          description: `Compra unificada ${purchase.supplier} (${purchase.invoiceRef || 'S/F'}) · Imputado a ${neg === 'sj_creative' ? 'SJ Creative' : 'El Artesano'}`.slice(0, 300),
          purchaseId: id,
          registeredBy: currentUser.name,
          ...ownershipMetaForScope(neg),
        });
      }
    }
    if (generatedTxs.length > 0) {
      const nextTxs = [...generatedTxs, ...transactions];
      setTransactions(nextTxs);
      persistCollection('transactions', nextTxs);
    }

    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'purchases', id), stripUndefined(full));
        for (const [matId, delta] of stockDeltas.entries()) {
          const target = materials.find((m) => m.id === matId);
          if (target) {
            const nextQty = Math.max(0, Number((target.stockQty + delta).toFixed(2)));
            await updateDoc(doc(db, 'materials', matId), { stockQty: nextQty });
          }
        }
        for (const tx of generatedTxs) {
          await setDoc(doc(db, 'transactions', tx.id), stripUndefined(tx));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `purchases/${id}`);
      }
    }
    showToast(`Compra a ${purchase.supplier} registrada e inventarios actualizados.`, 'success');
  };

  const saveDynamicRole = async (role: DynamicRole) => {
    if (workstationProfile !== 'admin_tecnico') {
      showToast('Solo Admin Técnico puede editar roles dinámicos.', 'warning');
      return;
    }
    const existing = dynamicRoles.find((r) => r.id === role.id);
    const full = { ...role, updatedAt: new Date().toISOString(), ...(existing ? preserveOwnership(existing) : ownershipMeta()) };
    const nextRoles = existing
      ? dynamicRoles.map((r) => (r.id === role.id ? full : r))
      : [...dynamicRoles, full];
    setDynamicRoles(nextRoles);
    persistCollection('dynamicRoles', nextRoles);
    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'roles', role.id), stripUndefined(full));
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `roles/${role.id}`);
      }
    }
    showToast(`Rol "${role.name}" guardado.`, 'success');
  };

  const saveStaffMember = async (member: StaffMember) => {
    if (workstationProfile !== 'dueno' && workstationProfile !== 'admin_tecnico') {
      showToast('Solo Gerencia o Admin Técnico pueden gestionar colaboradores.', 'warning');
      return;
    }
    const existing = staffMembers.find((s) => s.id === member.id);
    const full = { ...member, ...(existing ? preserveOwnership(existing) : ownershipMeta()) };
    const nextStaff = existing
      ? staffMembers.map((s) => (s.id === member.id ? full : s))
      : [...staffMembers, full];
    setStaffMembers(nextStaff);
    persistCollection('staffMembers', nextStaff);
    if (firebaseUser) {
      try {
        await setDoc(doc(db, 'staff', member.id), stripUndefined(full));
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `staff/${member.id}`);
      }
    }
    showToast(`Perfil de ${member.name} guardado.`, 'success');
  };

  const deleteStaffMember = async (staffId: string) => {
    if (!['dueno', 'admin_tecnico'].includes(workstationProfile)) {
      showToast('Solo Gerencia o Admin Técnico puede eliminar colaboradores.', 'warning');
      return;
    }
    const nextStaff = staffMembers.filter((s) => s.id !== staffId);
    setStaffMembers(nextStaff);
    persistCollection('staffMembers', nextStaff);
    if (firebaseUser) {
      try {
        await deleteDoc(doc(db, 'staff', staffId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `staff/${staffId}`);
      }
    }
    showToast('Colaborador eliminado.', 'info');
  };

  const syncMemberUidAcrossCollections = async (
    targetUid: string,
    profile: AccessProfile | null,
    active: boolean
  ) => {
    if (!firebaseUser) return;
    const normalized = profile ? normalizeLegacyStationRole(profile) : null;
    const shouldIncludeBusiness = (negocio?: NegocioId) => {
      if (!active || !normalized) return false;
      if (normalized === 'dueno' || normalized === 'admin_tecnico') return true;
      return (
        ((normalized === 'mostrador' || normalized === 'operador_laser') && negocio === 'sj_creative') ||
        (normalized === 'auxiliar_carpinteria' && negocio === 'el_artesano')
      );
    };
    const shouldIncludeLedger = (ledger?: FinancialTransaction['ledger']) => {
      if (!active || !normalized) return false;
      if (normalized === 'dueno' || normalized === 'admin_tecnico') return true;
      return (
        (normalized === 'mostrador' && ledger === 'sj_creative') ||
        (normalized === 'auxiliar_carpinteria' && ledger === 'el_artesano')
      );
    };
    const updates: Array<{ col: string; id: string; nextMembers: string[] }> = [];

    const planDoc = (
      col: string,
      docData: { id: string; ownerUid?: string; memberUids?: string[] },
      include: boolean
    ) => {
      const baseOwner = docData.ownerUid || firebaseUser.uid;
      const current = Array.isArray(docData.memberUids) && docData.memberUids.length > 0 ? docData.memberUids : [baseOwner];
      const next = include
        ? Array.from(new Set([...current, targetUid])).slice(0, 10)
        : current.filter((u) => u !== targetUid);
      if (next.length === 0) next.push(baseOwner);
      const changed =
        next.length !== current.length || next.some((u, idx) => current[idx] !== u);
      if (changed) {
        updates.push({ col, id: docData.id, nextMembers: next });
      }
    };

    const isExecRole = normalized === 'dueno' || normalized === 'admin_tecnico';
    const isLaserRole = isExecRole || normalized === 'mostrador' || normalized === 'operador_laser';
    const isCommercialRole = isExecRole || normalized === 'mostrador';

    workOrders.forEach((o) => planDoc('orders', o, shouldIncludeBusiness(o.negocioResponsable)));
    quotes.forEach((q) => planDoc('quotes', q, shouldIncludeBusiness(q.negocioResponsable)));
    materials.forEach((m) => planDoc('materials', m, shouldIncludeBusiness(m.negocioId)));
    offcuts.forEach((o) => planDoc('offcuts', o, shouldIncludeBusiness(o.negocioId)));
    transactions.forEach((t) => planDoc('transactions', t, shouldIncludeLedger(t.ledger)));
    laserParams.forEach((l) => planDoc('laserParams', l, active && isLaserRole));
    scrapReports.forEach((s) => planDoc('scrapReports', s, active && isLaserRole));
    purchases.forEach((p) => planDoc('purchases', p, active && isExecRole));
    interCompanyEntries.forEach((ic) => planDoc('interCompanyEntries', ic, active && isExecRole));
    blindCashCloses.forEach((bc) => planDoc('blindCashCloses', bc, active && isCommercialRole));
    approvalRequests.forEach((ar) => planDoc('approvalRequests', ar, active && isCommercialRole));
    vitrinaItems.forEach((vi) => planDoc('vitrina', vi, active && isCommercialRole));
    clients.forEach((c) => planDoc('clients', c, active && isCommercialRole));
    attendanceRecords.forEach((a) => planDoc('attendance', a, active && Boolean(normalized)));
    dynamicRoles.forEach((r) => planDoc('roles', r, active && Boolean(normalized)));
    staffMembers.forEach((s) => planDoc('staff', s, active && Boolean(normalized)));
    catalogProducts.forEach((c) => planDoc('catalog', c, active && Boolean(normalized)));
    notifications.forEach((n) => planDoc('notifications', n, active && isCommercialRole));
    if (settings.ownerUid) {
      planDoc('settings', { id: 'workshop', ownerUid: settings.ownerUid, memberUids: settings.memberUids }, active && Boolean(normalized));
    }

    for (let i = 0; i < updates.length; i += 350) {
      const chunk = updates.slice(i, i + 350);
      const batch = writeBatch(db);
      chunk.forEach((u) => {
        batch.update(doc(db, u.col, u.id), { memberUids: u.nextMembers });
      });
      await batch.commit();
    }
  };

  const assignUserAccessProfile = async (input: {
    uid: string;
    email: string;
    displayName: string;
    profile: AccessProfile;
    staffId?: string;
    active?: boolean;
  }) => {
    const cleanUid = input.uid.trim();
    if (!cleanUid || !firebaseUser) return;
    const normProfile = normalizeLegacyStationRole(input.profile);
    const allowedBusinesses: NegocioId[] =
      normProfile === 'dueno' || normProfile === 'admin_tecnico'
        ? ['sj_creative', 'el_artesano']
        : normProfile === 'mostrador' || normProfile === 'operador_laser'
          ? ['sj_creative']
          : ['el_artesano'];
    const isActive = input.active ?? true;

    const record: UserAccessProfile = {
      id: cleanUid,
      uid: cleanUid,
      email: input.email.trim(),
      displayName: input.displayName.trim(),
      staffId: input.staffId || undefined,
      profile: normProfile,
      allowedBusinesses,
      active: isActive,
      updatedAt: new Date().toISOString(),
    };

    try {
      await setDoc(doc(db, 'userProfiles', cleanUid), stripUndefined(record));
      await syncMemberUidAcrossCollections(cleanUid, normProfile, isActive);
      showToast(
        `Perfil Firestore "${normProfile.toUpperCase()}" asignado y sincronizado para ${record.displayName}.`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `userProfiles/${cleanUid}`);
    }
  };

  const removeUserAccessProfile = async (uid: string) => {
    const cleanUid = uid.trim();
    if (!cleanUid || !firebaseUser) return;
    try {
      await syncMemberUidAcrossCollections(cleanUid, null, false);
      await deleteDoc(doc(db, 'userProfiles', cleanUid));
      showToast('Acceso de usuario revocado y eliminado de colecciones.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `userProfiles/${cleanUid}`);
    }
  };

  const syncDriveOrders = async (_overwriteExisting = false) => {
    if (!firebaseUser) {
      showToast(
        'Modo local protegido: tus pedidos reales permanecen intactos. Inicia sesión en la nube para sincronizar.',
        'info'
      );
      return;
    }
    if (!ENABLE_DEMO_SEED || settings.productionMode !== false) {
      showToast('Sincronización en tiempo real activa con Firestore (sin sobrescribir pedidos).', 'success');
      return;
    }
    try {
      const existingById = new Map(workOrders.map((w) => [w.id, w]));
      const targets = INITIAL_WORK_ORDERS.filter((w) => !existingById.has(w.id));
      if (targets.length === 0) {
        showToast('Todos los pedidos ya están sincronizados en Firestore.', 'info');
        return;
      }
      const batch = writeBatch(db);
      targets.forEach((w) => {
        batch.set(
          doc(db, 'orders', w.id),
          stripUndefined({
            ...w,
            ...ownershipMetaForScope(w.negocioResponsable),
          })
        );
      });
      await batch.commit();
      showToast(`${targets.length} pedidos faltantes sincronizados en Firestore.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'orders/sync_drive');
    }
  };

  return (
    <WorkshopContext.Provider
      value={{
        firebaseUser,
        quickSession,
        isOwnerUser,
        authReady,
        dbReady,
        isSeeding,
        isMasterUser,
        profileLoaded,
        userAccessProfile,
        userAccessProfiles,
        loginWithStation,
        logoutQuickSession,
        getServerAuthHeaders,
        authError,
        signIn,
        signOut,
        vitrinaItems,
        saveVitrinaItem,
        deleteVitrinaItem,
        seedDefaultVitrinaCatalog,
        publicStorefrontConfig,
        submitPublicPortalOrder,
        approvePortalOrderForCutting,
        workstationProfile,
        stationPinHashes,
        updateStationPin,
        switchWorkstationProfile,
        approvalRequests,
        createApprovalRequest,
        resolveApprovalRequest,
        recordManagementWithdrawal,
        sendInternalLaserOrderFromArtesano,
        interCompanyEntries,
        reconcileInterCompanyEntry,
        blindCashCloses,
        submitBlindCashClose,
        scrapReports,
        reportLaserScrap,
        weeklyScrapPercent,
        assignOffcutToProduction,
        scheduleArtesanoVisitLead,
        exportDatabaseBackup,
        logLaserMaintenanceMinutes,
        resetLaserMaintenanceCycle,
        completeLaserOrderFromStation,
        assignOrderOffcutMetadata,
        updateLaserBatchStatus,
        completeLaserBatchFromStation,
        attachSvgToOrder,
        currentUser,
        activeRole,
        staffMembers,
        dynamicRoles,
        switchStationUser,
        hasPermission,
        canAccessBusiness,
        settings,
        ruijieMachine,
        laserParams,
        materials,
        offcuts,
        clients,
        quotes,
        workOrders,
        catalogProducts,
        attendanceRecords,
        transactions,
        purchases,
        notifications,
        unreadNotificationsCount,
        mobileSession,
        operationalOrders,
        loginMobileWorker,
        toggleLunchBreak,
        endMobileShift,
        startOrderTask,
        pauseOrderTask,
        completeOrderTask,
        markNotificationRead,
        markAllNotificationsRead,
        toast,
        showToast,
        dismissToast,
        updateSettings,
        updateRuijieStatus,
        saveLaserParam,
        deleteLaserParam,
        addMaterial,
        updateMaterialStock,
        updateMaterial,
        addOffcut,
        useOffcut,
        applyBoardCutToInventory,
        addClient,
        updateClient,
        saveQuote,
        updateQuoteStatus,
        convertQuoteToWorkOrder,
        createDirectOrder,
        updateOrderInline,
        assignOrderResponsible,
        delegateArtesanoOrder,
        recordPayment,
        attachPaymentReceipt,
        toggleChecklistItem,
        reportLaserExecution,
        reportCarpentryExecution,
        deleteWorkOrder,
        clockIn,
        clockOut,
        addTransaction,
        markTransactionPaid,
        deleteTransaction,
        registerUnifiedPurchase,
        saveDynamicRole,
        saveStaffMember,
        deleteStaffMember,
        assignUserAccessProfile,
        removeUserAccessProfile,
        syncDriveOrders,
      }}
    >
      {children}
    </WorkshopContext.Provider>
  );
};

export const useWorkshop = () => {
  const ctx = useContext(WorkshopContext);
  if (!ctx) throw new Error('useWorkshop debe usarse dentro de WorkshopProvider');
  return ctx;
};
