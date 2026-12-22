import { WorkstationProfile } from '../../types';

export type StationRoleId = WorkstationProfile;

export type AppModuleId =
  | 'owner_hub'
  | 'artesano_taller'
  | 'laser_station'
  | 'toppers_svg'
  | 'orders_sj'
  | 'quoter_sj'
  | 'vitrina_sj'
  | 'finances'
  | 'finances_sj'
  | 'finances_artesano'
  | 'inventory'
  | 'inventory_sj'
  | 'inventory_artesano'
  | 'crm'
  | 'hr'
  | 'settings_admin'
  | 'db_architecture'
  | 'master_formulas';

export type AccessLevel = 'hidden' | 'read' | 'limited' | 'full';

export interface StationRoleMeta {
  id: StationRoleId;
  label: string;
  shortLabel: string;
  subtitle: string;
  summary: string;
  testDisplayName: string;
  staffId: string;
  badgeClass: string;
  accentBg: string;
  activeBorder: string;
}

export const STATION_ROLES_LIST: StationRoleMeta[] = [
  {
    id: 'dueno',
    label: 'Dueño · Gerente Taller & Supervisor SJ',
    shortLabel: 'Dueño',
    subtitle: 'Control Total El Artesano · Solo Lectura + Aprobaciones SJ',
    summary:
      'Opera Taller El Artesano (melamina, despiece, compras, jornales) y supervisa Almacén SJ en modo Solo Lectura con Retiro de Gerencia y Bandeja de Aprobaciones.',
    testDisplayName: 'Stevenson (Dueño)',
    staffId: 'user-stevenson',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    accentBg: 'bg-amber-100/80 text-amber-800',
    activeBorder: 'border-amber-500 bg-amber-50/60',
  },
  {
    id: 'mostrador',
    label: 'Mostrador SJ · Atención al Cliente',
    shortLabel: 'Mostrador SJ',
    subtitle: 'Cotizador Real, Planos .SVG, Pedidos y Caja/Vitrina',
    summary:
      'Cotiza por costos reales, genera planos .SVG listos para LightBurn, adjunta archivos a órdenes, vende vitrina y cobra abonos del turno.',
    testDisplayName: 'Alexis (Mostrador SJ)',
    staffId: 'user-alexis',
    badgeClass: 'bg-[#EAF6F9] text-[#0E5D6D] border-[#BDE0E8]',
    accentBg: 'bg-[#229BB1]/10 text-[#179BAE]',
    activeBorder: 'border-[#229BB1] bg-[#229BB1]/5',
  },
  {
    id: 'operador_laser',
    label: 'Operador Láser · Estación Ruijie 1390',
    shortLabel: 'Operador Láser',
    subtitle: 'Cola Láser LightBurn, Banco de Retales y Fichaje',
    summary:
      'Estación de ejecución rápida: descarga .SVG listos para LightBurn, aplica retales, reporta mermas, limpia la Ruijie 1390 y marca terminado. Sin precios ni diseño.',
    testDisplayName: 'Wilfran (Operador Láser)',
    staffId: 'user-wilfran',
    badgeClass: 'bg-cyan-100 text-cyan-900 border-cyan-300',
    accentBg: 'bg-cyan-100 text-cyan-800',
    activeBorder: 'border-cyan-500 bg-cyan-50/60',
  },
  {
    id: 'auxiliar_carpinteria',
    label: 'Auxiliar Carpintería · Taller El Artesano',
    shortLabel: 'Auxiliar Taller',
    subtitle: 'Kanban Obras, Lista de Despiece, Herrajes y Fichaje',
    summary:
      'Ejecuta despiece 2D, marca herrajes usados, ve datos de obra y avanza etapas de carpintería sin precios ni márgenes. Puede solicitar placas internas a SJ.',
    testDisplayName: 'Auxiliar Carpintería',
    staffId: 'user-carlos',
    badgeClass: 'bg-orange-100 text-orange-900 border-orange-300',
    accentBg: 'bg-orange-100 text-orange-800',
    activeBorder: 'border-orange-500 bg-orange-50/60',
  },
  {
    id: 'admin_tecnico',
    label: 'Admin Técnico · Sistemas y Configuración',
    shortLabel: 'Admin Técnico',
    subtitle: 'Arquitectura DB, Fórmulas Maestras, PINs y Respaldo Total',
    summary:
      'Control total de módulos técnicos, costos base/multiplicadores maestros, configuración de PINs de los 5 perfiles y respaldo JSON de la base de datos.',
    testDisplayName: 'Admin Técnico (Sistemas)',
    staffId: 'user-stevenson',
    badgeClass: 'bg-slate-900 text-white border-slate-900',
    accentBg: 'bg-slate-900 text-white',
    activeBorder: 'border-slate-900 bg-slate-100/70',
  },
];

export const ROLE_META_MAP: Record<StationRoleId, StationRoleMeta> = STATION_ROLES_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<StationRoleId, StationRoleMeta>
);

export function normalizeLegacyStationRole(raw?: string | null): StationRoleId {
  if (raw === 'dueno' || raw === 'gerencia') return 'dueno';
  if (raw === 'mostrador' || raw === 'sj') return 'mostrador';
  if (raw === 'operador_laser' || raw === 'laser') return 'operador_laser';
  if (raw === 'auxiliar_carpinteria' || raw === 'artesano') return 'auxiliar_carpinteria';
  if (raw === 'admin_tecnico') return 'admin_tecnico';
  return 'mostrador';
}

/**
 * Matriz Definitiva de los 5 Roles y Permisos (RBAC)
 * - 'hidden': Módulo completamente oculto y bloqueado
 * - 'read': Estricto Modo Solo Lectura (Supervisión / Consulta)
 * - 'limited': Acceso operativo acotado (ej. solo turno actual, solo su fichaje, sin precios)
 * - 'full': Control total de lectura y escritura
 */
const RBAC_MATRIX: Record<StationRoleId, Record<AppModuleId, AccessLevel>> = {
  dueno: {
    owner_hub: 'full',
    artesano_taller: 'full',
    laser_station: 'hidden', // Oculto: solo ve alerta mantenimiento 15h en Supervisión SJ
    toppers_svg: 'hidden', // Exclusivo Mostrador SJ y Admin Técnico
    orders_sj: 'full', // Control completo Gerencia SJ + El Artesano
    quoter_sj: 'full', // Cotización y control de tarifas SJ + El Artesano
    vitrina_sj: 'full', // Gestión de vitrina y marcación Bodegazo
    finances: 'full', // Contabilidad Dual completa SJ + El Artesano
    finances_sj: 'full',
    finances_artesano: 'full',
    inventory: 'full', // Inventario completo SJ + El Artesano
    inventory_sj: 'full',
    inventory_artesano: 'full',
    crm: 'full',
    hr: 'full',
    settings_admin: 'full',
    db_architecture: 'hidden',
    master_formulas: 'full',
  },
  mostrador: {
    owner_hub: 'hidden',
    artesano_taller: 'hidden', // Solo botón "Agendar Visita de Medidas (El Artesano)"
    laser_station: 'hidden',
    toppers_svg: 'full', // Mostrador pre-diseña y adjunta .SVG 1:1 mm para LightBurn
    orders_sj: 'full',
    quoter_sj: 'full',
    vitrina_sj: 'full',
    finances: 'limited', // Solo Caja del Día SJ (turno actual, ingresos/abonos)
    finances_sj: 'limited',
    finances_artesano: 'hidden',
    inventory: 'read', // Solo consulta stock SJ para no vender agotados (sin costos)
    inventory_sj: 'read',
    inventory_artesano: 'hidden',
    crm: 'limited', // Solo clientes SJ, no borra registros
    hr: 'limited', // Solo su fichaje Entrada/Salida
    settings_admin: 'hidden',
    db_architecture: 'hidden',
    master_formulas: 'hidden',
  },
  operador_laser: {
    owner_hub: 'hidden',
    artesano_taller: 'hidden',
    laser_station: 'full', // Cola Láser (ejecución rápida LightBurn, cero CAD, cero precios)
    toppers_svg: 'hidden', // El pre-diseño se hace en Mostrador
    orders_sj: 'hidden', // Usa únicamente Cola Láser, Retales y Fichaje
    quoter_sj: 'hidden',
    vitrina_sj: 'hidden',
    finances: 'hidden',
    finances_sj: 'hidden',
    finances_artesano: 'hidden',
    inventory: 'limited', // Acceso directo a Banco de Retales SJ sin precios ni compras
    inventory_sj: 'limited',
    inventory_artesano: 'hidden',
    crm: 'hidden',
    hr: 'limited', // Solo su fichaje Entrada/Salida
    settings_admin: 'hidden',
    db_architecture: 'hidden',
    master_formulas: 'hidden',
  },
  auxiliar_carpinteria: {
    owner_hub: 'hidden',
    artesano_taller: 'limited', // Despiece, herrajes, avanza etapas sin precios
    laser_station: 'hidden',
    toppers_svg: 'hidden',
    orders_sj: 'hidden', // Ve solo Kanban El Artesano sin precios
    quoter_sj: 'hidden',
    vitrina_sj: 'hidden',
    finances: 'hidden',
    finances_sj: 'hidden',
    finances_artesano: 'hidden',
    inventory: 'limited', // Solo consumo de herrajes El Artesano sin precios
    inventory_sj: 'hidden',
    inventory_artesano: 'limited',
    crm: 'read', // Solo datos de obra (dirección / teléfono entrega)
    hr: 'limited', // Solo su fichaje Entrada/Salida
    settings_admin: 'hidden',
    db_architecture: 'hidden',
    master_formulas: 'hidden',
  },
  admin_tecnico: {
    owner_hub: 'full',
    artesano_taller: 'full',
    laser_station: 'full',
    toppers_svg: 'full',
    orders_sj: 'full',
    quoter_sj: 'full',
    vitrina_sj: 'full',
    finances: 'full',
    finances_sj: 'full',
    finances_artesano: 'full',
    inventory: 'full',
    inventory_sj: 'full',
    inventory_artesano: 'full',
    crm: 'full',
    hr: 'full',
    settings_admin: 'full',
    db_architecture: 'full',
    master_formulas: 'full',
  },
};

export function getAccessLevel(role: StationRoleId, module: AppModuleId): AccessLevel {
  return RBAC_MATRIX[role]?.[module] ?? 'hidden';
}

export function canView(role: StationRoleId, module: AppModuleId): boolean {
  return getAccessLevel(role, module) !== 'hidden';
}

export function canEdit(role: StationRoleId, module: AppModuleId): boolean {
  const level = getAccessLevel(role, module);
  return level === 'full' || level === 'limited';
}

export function isReadOnly(role: StationRoleId, module: AppModuleId): boolean {
  return getAccessLevel(role, module) === 'read';
}

export function canSeePrices(role: StationRoleId): boolean {
  return role !== 'operador_laser' && role !== 'auxiliar_carpinteria';
}

/** Costos de compra, márgenes netos y desgloses internos solo para Gerencia/Admin */
export function canSeeMargins(role: StationRoleId): boolean {
  return role === 'dueno' || role === 'admin_tecnico';
}

export function getRoleMeta(role: StationRoleId): StationRoleMeta {
  return ROLE_META_MAP[role] || ROLE_META_MAP.mostrador;
}
